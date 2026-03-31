/**
 * 归档文书数据读取模块
 * 支持从 CSV/JSON 文件读取归档文书数据，并提供文书类型识别和索引构建功能
 */

import { parse } from 'csv-parse';
import { readFileSync, readdirSync, existsSync } from 'fs';
import { resolve, extname } from 'path';
import type { ArchivedDocument, Patient } from './types.js';
import { log } from './logger.js';

/**
 * 文书别名映射
 * 用于将文书名称的别名映射到标准文书类型
 */
export interface DocumentAlias {
  /** 别名 */
  alias: string;
  /** 映射到的标准文书类型 */
  docType: string;
  /** 映射到的标准文书名称 */
  docName: string;
}

/**
 * 文书别名配置
 */
export interface AliasConfig {
  /** 别名映射列表 */
  aliases: DocumentAlias[];
}

/**
 * 归档文书索引
 * patientId -> ArchivedDocument[]
 */
export type ArchiveIndex = Map<string, ArchivedDocument[]>;

/**
 * 归档文书读取器
 * 支持 CSV、JSON 格式，以及批量目录读取
 * 提供文书类型识别和索引构建功能
 */
export class ArchiveReader {

  private aliasConfig: AliasConfig | null = null;
  private aliasesLoaded: boolean = false;

  /**
   * 从CSV文件读取归档文书数据
   * @param filePath CSV文件路径
   * @returns 归档文书数组
   */
  async readFromCSV(filePath: string): Promise<ArchivedDocument[]> {
    const archives: ArchivedDocument[] = [];

    try {
      if (!existsSync(resolve(filePath))) {
        log.warn(`CSV文件不存在: ${filePath}`);
        return archives;
      }

      const fileContent = readFileSync(resolve(filePath), 'utf-8');

      if (!fileContent.trim()) {
        log.warn(`CSV文件为空: ${filePath}`);
        return archives;
      }

      const records: Record<string, string>[] = [];
      const parser = parse({
        columns: true,
        skip_empty_lines: true,
        trim: true,
        relaxColumnCount: true
      });

      parser.write(fileContent);
      parser.end();

      for await (const record of parser) {
        records.push(record);
      }

      for (const record of records) {
        try {
          const archive = this.normalizeRecord(record);
          if (archive) {
            archives.push(archive);
          }
        } catch (err) {
          log.warn(`解析CSV记录失败: ${JSON.stringify(record)}, 错误: ${err}`);
        }
      }

      log.info(`从CSV读取 ${archives.length} 条归档文书: ${filePath}`);
    } catch (err) {
      log.error(`读取CSV文件失败: ${filePath}`, err);
      throw err;
    }

    return archives;
  }

  /**
   * 从JSON文件读取归档文书数据
   * @param filePath JSON文件路径
   * @returns 归档文书数组
   */
  async readFromJSON(filePath: string): Promise<ArchivedDocument[]> {
    try {
      if (!existsSync(resolve(filePath))) {
        log.warn(`JSON文件不存在: ${filePath}`);
        return [];
      }

      const fileContent = readFileSync(resolve(filePath), 'utf-8');

      if (!fileContent.trim()) {
        log.warn(`JSON文件为空: ${filePath}`);
        return [];
      }

      const data = JSON.parse(fileContent);
      const archives: ArchivedDocument[] = [];

      // 支持单条记录或数组
      const records = Array.isArray(data) ? data : [data];

      for (const record of records) {
        try {
          const archive = this.normalizeRecord(record);
          if (archive) {
            archives.push(archive);
          }
        } catch (err) {
          log.warn(`解析JSON记录失败: ${JSON.stringify(record)}, 错误: ${err}`);
        }
      }

      log.info(`从JSON读取 ${archives.length} 条归档文书: ${filePath}`);
      return archives;
    } catch (err) {
      log.error(`读取JSON文件失败: ${filePath}`, err);
      throw err;
    }
  }

  /**
   * 从目录批量读取所有CSV/JSON归档文书文件
   * @param dirPath 目录路径
   * @returns 所有归档文书数组
   */
  async readFromDirectory(dirPath: string): Promise<ArchivedDocument[]> {
    const allArchives: ArchivedDocument[] = [];

    try {
      if (!existsSync(resolve(dirPath))) {
        log.warn(`归档目录不存在: ${dirPath}`);
        return allArchives;
      }

      const files = readdirSync(resolve(dirPath));

      for (const file of files) {
        const ext = extname(file).toLowerCase();
        const filePath = resolve(dirPath, file);

        try {
          if (ext === '.csv') {
            const archives = await this.readFromCSV(filePath);
            allArchives.push(...archives);
          } else if (ext === '.json') {
            const archives = await this.readFromJSON(filePath);
            allArchives.push(...archives);
          }
        } catch (err) {
          log.warn(`跳过文件 ${file}: ${err}`);
        }
      }

      log.info(`目录共读取 ${allArchives.length} 条归档文书`);

      // 按 docId 去重
      const uniqueArchives = this.deduplicateArchives(allArchives);
      log.info(`去重后 ${uniqueArchives.length} 条归档文书`);

      return uniqueArchives;
    } catch (err) {
      log.error(`读取目录失败: ${dirPath}`, err);
      throw err;
    }
  }

  /**
   * 为所有患者构建归档文书索引
   * @param patients 患者数组
   * @param archives 归档文书数组
   * @returns patientId -> ArchivedDocument[] 的映射
   */
  buildArchiveIndex(patients: Patient[], archives: ArchivedDocument[]): ArchiveIndex {
    // 首先按 patientId 分组
    const index = new Map<string, ArchivedDocument[]>();

    // 初始化所有患者的索引（即使没有归档文书也保留条目）
    for (const patient of patients) {
      index.set(patient.patientId, []);
    }

    // 填入归档文书
    for (const archive of archives) {
      const existing = index.get(archive.patientId);
      if (existing) {
        existing.push(archive);
      } else {
        // 如果患者不在列表中，仍然添加到索引（处理额外数据）
        index.set(archive.patientId, [archive]);
      }
    }

    // 对每个患者的文书按创建时间排序
    for (const [_patientId, docs] of index) {
      docs.sort((a, b) => new Date(a.createTime).getTime() - new Date(b.createTime).getTime());
    }

    log.info(`构建归档索引: ${index.size} 个患者, ${archives.length} 条文书`);
    return index;
  }

  /**
   * 根据文书名称识别文书类型
   * 支持别名映射
   * @param docName 文书名称
   * @returns 识别后的标准文书类型，如果无法识别则返回原始名称
   */
  detectDocumentType(docName: string): string {
    if (!docName) {
      return '';
    }

    // 确保别名配置已加载
    if (!this.aliasesLoaded) {
      this.loadAliasConfig();
    }

    // 标准化输入（转小写，去除空格）
    const normalizedDocName = docName.trim().toLowerCase();

    // 如果配置了别名，尝试匹配别名
    if (this.aliasConfig && this.aliasConfig.aliases) {
      for (const alias of this.aliasConfig.aliases) {
        const normalizedAlias = alias.alias.trim().toLowerCase();
        if (normalizedDocName.includes(normalizedAlias) || normalizedAlias.includes(normalizedDocName)) {
          log.debug(`文书名称 "${docName}" 匹配到别名 "${alias.alias}" -> ${alias.docType}`);
          return alias.docType;
        }
      }
    }

    // 常见文书类型识别（内置逻辑）
    const builtInMappings: [string, string][] = [
      // 知情同意类
      ['知情同意', 'consent'],
      ['同意书', 'consent'],
      ['知情', 'consent'],
      // 病程记录类
      ['病程记录', 'progress_note'],
      ['病程', 'progress_note'],
      ['日常病程', 'progress_note'],
      // 手术记录类
      ['手术记录', 'surgery_record'],
      ['手术', 'surgery_record'],
      ['操作记录', 'surgery_record'],
      // 医嘱单类
      ['医嘱', 'order_sheet'],
      ['医嘱单', 'order_sheet'],
      // 护理记录类
      ['护理记录', 'nursing_record'],
      ['护理', 'nursing_record'],
      // 检查报告类
      ['检查报告', 'exam_report'],
      ['报告', 'exam_report'],
      ['检验报告', 'lab_report'],
      // 诊断证明类
      ['诊断证明', 'diagnosis_proof'],
      ['诊断', 'diagnosis'],
      // 出院记录类
      ['出院记录', 'discharge_record'],
      ['出院小结', 'discharge_summary'],
      // 入院记录类
      ['入院记录', 'admission_record'],
      ['入院', 'admission'],
      // 死亡记录类
      ['死亡', 'death_record'],
      // 麻醉记录类
      ['麻醉记录', 'anesthesia_record'],
      ['麻醉', 'anesthesia'],
      // 输血记录类
      ['输血记录', 'blood_transfusion_record'],
      ['输血', 'blood_transfusion'],
      // 特殊药物类
      ['化疗', 'chemotherapy'],
      ['放疗', 'radiotherapy'],
      // 支架类
      ['支架', 'stent'],
      // 会诊记录类
      ['会诊', 'consultation'],
      // 查房记录类
      ['查房', 'ward_round'],
      // 交班记录类
      ['交班', 'shift_handover'],
      //接班记录
      ['接班', 'shift_receive']
    ];

    for (const [keyword, docType] of builtInMappings) {
      if (normalizedDocName.includes(keyword.toLowerCase())) {
        return docType;
      }
    }

    // 无法识别时返回原始名称（标准化后）
    return normalizedDocName;
  }

  /**
   * 加载别名配置文件
   */
  private loadAliasConfig(): void {
    try {
      const aliasPath = resolve('data/document-aliases.json');
      if (existsSync(aliasPath)) {
        const content = readFileSync(aliasPath, 'utf-8');
        this.aliasConfig = JSON.parse(content);
        log.info(`已加载文书别名配置: ${this.aliasConfig!.aliases.length} 条别名`);
      } else {
        log.info(`文书别名配置文件不存在，使用内置识别规则: ${aliasPath}`);
        this.aliasConfig = { aliases: [] };
      }
    } catch (err) {
      log.warn(`加载文书别名配置失败: ${err}，使用内置识别规则`);
      this.aliasConfig = { aliases: [] };
    }
    this.aliasesLoaded = true;
  }

  /**
   * 标准化不同格式的记录为 ArchivedDocument 对象
   * @param record 原始记录
   * @returns 标准化后的 ArchivedDocument 对象，如果记录无效则返回 null
   */
  private normalizeRecord(record: Record<string, unknown>): ArchivedDocument | null {
    if (!record) {
      return null;
    }

    // 获取必填字段
    const patientId = this.getStringValue(record, 'patientId');
    if (!patientId) {
      log.warn(`归档文书记录缺少 patientId 字段: ${JSON.stringify(record)}`);
      return null;
    }

    const docName = this.getStringValue(record, 'docName');
    if (!docName) {
      log.warn(`归档文书 ${patientId} 缺少 docName 字段`);
      return null;
    }

    // 获取可选字段
    const docId = this.getStringValue(record, 'docId') || `doc_${patientId}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const docType = this.getStringValue(record, 'docType') || this.detectDocumentType(docName);
    const createTime = this.getStringValue(record, 'createTime') || new Date().toISOString();
    const creator = this.getStringValue(record, 'creator');

    return {
      docId,
      docType,
      docName,
      createTime,
      creator: creator || undefined,
      patientId
    };
  }

  /**
   * 获取字符串值
   */
  private getStringValue(record: Record<string, unknown>, field: string): string | null {
    const value = record[field];
    if (value === null || value === undefined) {
      return null;
    }
    if (typeof value === 'string') {
      return value.trim() || null;
    }
    return String(value);
  }

  /**
   * 按 docId 去重
   */
  private deduplicateArchives(archives: ArchivedDocument[]): ArchivedDocument[] {
    const map = new Map<string, ArchivedDocument>();
    for (const archive of archives) {
      if (!map.has(archive.docId)) {
        map.set(archive.docId, archive);
      }
    }
    return Array.from(map.values());
  }
}