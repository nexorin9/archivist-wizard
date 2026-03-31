/**
 * 患者数据读取模块
 * 支持从 CSV/JSON 文件读取患者数据，并标准化为统一的 Patient 对象
 */

import { parse } from 'csv-parse';
import { readFileSync, readdirSync } from 'fs';
import { resolve, extname } from 'path';
import type {
  Patient,
  DrgRecord,
  SurgeryRecord
} from './types.js';
import { log } from './logger.js';

/**
 * 患者数据读取器
 * 支持 CSV、JSON 格式，以及批量目录读取
 */
export class PatientReader {

  /**
   * 从CSV文件读取患者数据
   * @param filePath CSV文件路径
   * @returns 患者数组
   */
  async readFromCSV(filePath: string): Promise<Patient[]> {
    const patients: Patient[] = [];

    try {
      const fileContent = readFileSync(resolve(filePath), 'utf-8');

      if (!fileContent.trim()) {
        log.warn(`CSV文件为空: ${filePath}`);
        return patients;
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
          const patient = this.normalizeRecord(record);
          if (patient) {
            patients.push(patient);
          }
        } catch (err) {
          log.warn(`解析CSV记录失败: ${JSON.stringify(record)}, 错误: ${err}`);
        }
      }
    } catch (err) {
      log.error(`读取CSV文件失败: ${filePath}`, err);
      throw err;
    }

    return patients;
  }

  /**
   * 从JSON文件读取患者数据
   * @param filePath JSON文件路径
   * @returns 患者数组
   */
  async readFromJSON(filePath: string): Promise<Patient[]> {
    try {
      const fileContent = readFileSync(resolve(filePath), 'utf-8');

      if (!fileContent.trim()) {
        log.warn(`JSON文件为空: ${filePath}`);
        return [];
      }

      const data = JSON.parse(fileContent);
      const patients: Patient[] = [];

      // 支持单条记录或数组
      const records = Array.isArray(data) ? data : [data];

      for (const record of records) {
        try {
          const patient = this.normalizeRecord(record);
          if (patient) {
            patients.push(patient);
          }
        } catch (err) {
          log.warn(`解析JSON记录失败: ${JSON.stringify(record)}, 错误: ${err}`);
        }
      }

      return patients;
    } catch (err) {
      log.error(`读取JSON文件失败: ${filePath}`, err);
      throw err;
    }
  }

  /**
   * 从目录批量读取所有CSV/JSON文件
   * @param dirPath 目录路径
   * @returns 所有患者数据合并后的数组
   */
  async readFromDirectory(dirPath: string): Promise<Patient[]> {
    const allPatients: Patient[] = [];

    try {
      const files = readdirSync(resolve(dirPath));

      for (const file of files) {
        const ext = extname(file).toLowerCase();
        const filePath = resolve(dirPath, file);

        try {
          if (ext === '.csv') {
            const patients = await this.readFromCSV(filePath);
            allPatients.push(...patients);
            log.info(`从CSV读取 ${patients.length} 条患者记录: ${file}`);
          } else if (ext === '.json') {
            const patients = await this.readFromJSON(filePath);
            allPatients.push(...patients);
            log.info(`从JSON读取 ${patients.length} 条患者记录: ${file}`);
          }
        } catch (err) {
          log.warn(`跳过文件 ${file}: ${err}`);
        }
      }

      // 按 patientId 去重
      const uniquePatients = this.deduplicatePatients(allPatients);
      log.info(`目录共读取 ${allPatients.length} 条记录，去重后 ${uniquePatients.length} 条`);

      return uniquePatients;
    } catch (err) {
      log.error(`读取目录失败: ${dirPath}`, err);
      throw err;
    }
  }

  /**
   * 标准化不同格式的记录为 Patient 对象
   * @param record 原始记录
   * @returns 标准化后的 Patient 对象，如果记录无效则返回 null
   */
  normalizeRecord(record: Record<string, unknown>): Patient | null {
    if (!record) {
      return null;
    }

    // 获取 patientId（必填字段）
    const patientId = this.getStringValue(record, 'patientId');
    if (!patientId) {
      log.warn(`记录缺少 patientId 字段: ${JSON.stringify(record)}`);
      return null;
    }

    // 获取日期（必填字段）
    const admissionDate = this.getStringValue(record, 'admissionDate');
    if (!admissionDate) {
      log.warn(`患者 ${patientId} 缺少 admissionDate 字段`);
      return null;
    }

    // 解析 DRG 信息
    const drg = this.parseDrgRecord(record);

    // 解析手术记录
    const surgeries = this.parseSurgeries(record);

    // 解析关键医嘱
    const criticalOrders = this.parseCriticalOrders(record);

    // 解析基本信息
    const name = this.getStringValue(record, 'name');
    const dischargeDate = this.getStringValue(record, 'dischargeDate');
    const doctor = this.getStringValue(record, 'doctor');
    const dept = this.getStringValue(record, 'dept');

    return {
      patientId,
      name: name || undefined,
      admissionDate,
      dischargeDate: dischargeDate || undefined,
      drg,
      surgeries,
      criticalOrders,
      archivedDocuments: [],
      doctor: doctor || undefined,
      dept: dept || undefined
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
   * 解析 DRG 记录
   */
  private parseDrgRecord(record: Record<string, unknown>): DrgRecord | undefined {
    const drgCode = this.getStringValue(record, 'drgCode');
    const drgName = this.getStringValue(record, 'drgName');

    if (!drgCode && !drgName) {
      return undefined;
    }

    return {
      code: drgCode || 'UNKNOWN',
      name: drgName || '未知DRG',
      adrg: this.getStringValue(record, 'adrg') || undefined,
      mdc: this.getStringValue(record, 'mdc') || undefined
    };
  }

  /**
   * 解析手术记录
   * 支持多种格式：
   * 1. surgeryCode, surgeryName 字段（单条手术）
   * 2. surgeries 数组字段
   * 3. surgeryCode1, surgeryName1, surgeryDate1 格式（多手术）
   */
  private parseSurgeries(record: Record<string, unknown>): SurgeryRecord[] {
    const surgeries: SurgeryRecord[] = [];

    // 格式1：surgeryCode, surgeryName 字段
    const singleSurgeryCode = this.getStringValue(record, 'surgeryCode');
    const singleSurgeryName = this.getStringValue(record, 'surgeryName');
    if (singleSurgeryCode || singleSurgeryName) {
      surgeries.push({
        surgeryCode: singleSurgeryCode || '',
        surgeryName: singleSurgeryName || '',
        surgeryDate: this.getStringValue(record, 'surgeryDate') || this.getStringValue(record, 'admissionDate') || '',
        surgeon: this.getStringValue(record, 'surgeon') || undefined,
        assistant: this.getStringValue(record, 'assistant') || undefined
      });
    }

    // 格式2：surgeries 数组
    const surgeriesField = record['surgeries'];
    if (Array.isArray(surgeriesField)) {
      for (const s of surgeriesField) {
        if (typeof s === 'object' && s !== null) {
          const surgeryObj = s as Record<string, unknown>;
          surgeries.push({
            surgeryCode: this.getStringValue(surgeryObj, 'surgeryCode') || '',
            surgeryName: this.getStringValue(surgeryObj, 'surgeryName') || '',
            surgeryDate: this.getStringValue(surgeryObj, 'surgeryDate') || '',
            surgeon: this.getStringValue(surgeryObj, 'surgeon') || undefined,
            assistant: this.getStringValue(surgeryObj, 'assistant') || undefined
          });
        }
      }
    }

    // 格式3：多手术字段（surgeryCode1, surgeryName1 等）
    for (let i = 1; i <= 10; i++) {
      const codeField = `surgeryCode${i}`;
      const nameField = `surgeryName${i}`;
      const code = this.getStringValue(record, codeField);
      const name = this.getStringValue(record, nameField);
      if (code || name) {
        surgeries.push({
          surgeryCode: code || '',
          surgeryName: name || '',
          surgeryDate: this.getStringValue(record, `surgeryDate${i}`) || '',
          surgeon: this.getStringValue(record, `surgeon${i}`) || undefined,
          assistant: this.getStringValue(record, `assistant${i}`) || undefined
        });
      }
    }

    // 过滤空手术记录
    return surgeries.filter(s => s.surgeryCode || s.surgeryName);
  }

  /**
   * 解析关键医嘱
   * 支持多种格式：
   * 1. orderCode 字段（单个医嘱代码，逗号分隔）
   * 2. criticalOrders 数组
   * 3. orderCode1, orderCode2 格式
   */
  private parseCriticalOrders(record: Record<string, unknown>): string[] {
    const orders: string[] = [];

    // 格式1：逗号分隔的 orderCode
    const orderCode = this.getStringValue(record, 'orderCode');
    if (orderCode) {
      orders.push(...orderCode.split(/[,，;；]/).map(o => o.trim()).filter(o => o));
    }

    // 格式2：criticalOrders 数组
    const criticalOrdersField = record['criticalOrders'];
    if (Array.isArray(criticalOrdersField)) {
      for (const o of criticalOrdersField) {
        if (typeof o === 'string' && o.trim()) {
          orders.push(o.trim());
        }
      }
    }

    // 格式3：多医嘱字段（orderCode1, orderCode2 等）
    for (let i = 1; i <= 20; i++) {
      const code = this.getStringValue(record, `orderCode${i}`);
      if (code) {
        orders.push(code);
      }
    }

    // 去重
    return [...new Set(orders)];
  }

  /**
   * 按 patientId 去重
   */
  private deduplicatePatients(patients: Patient[]): Patient[] {
    const map = new Map<string, Patient>();
    for (const patient of patients) {
      if (!map.has(patient.patientId)) {
        map.set(patient.patientId, patient);
      } else {
        // 合并手术和医嘱
        const existing = map.get(patient.patientId)!;
        if (patient.surgeries.length > 0) {
          existing.surgeries.push(...patient.surgeries);
        }
        if (patient.criticalOrders.length > 0) {
          existing.criticalOrders.push(...patient.criticalOrders);
        }
        // 数组去重
        existing.surgeries = this.deduplicateSurgeries(existing.surgeries);
        existing.criticalOrders = [...new Set(existing.criticalOrders)];
      }
    }
    return Array.from(map.values());
  }

  /**
   * 手术记录去重
   */
  private deduplicateSurgeries(surgeries: SurgeryRecord[]): SurgeryRecord[] {
    const map = new Map<string, SurgeryRecord>();
    for (const s of surgeries) {
      const key = `${s.surgeryCode}|${s.surgeryName}|${s.surgeryDate}`;
      if (!map.has(key)) {
        map.set(key, s);
      }
    }
    return Array.from(map.values());
  }
}
