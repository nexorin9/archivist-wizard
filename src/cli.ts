/**
 * 归档完整性逆向推断引擎 - CLI 主程序
 * 使用 commander.js 实现命令行接口
 */

import { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import chokidar, { type FSWatcher } from 'chokidar';
import { PatientReader } from './patient-reader.js';
import { ArchiveReader } from './archive-reader.js';
import { RuleMappingLoader } from './mapping-loader.js';
import { InferenceEngine } from './inference-engine.js';
import { HtmlReportGenerator } from './report-generator.js';
import { exportBatchToCSV, exportBatchToExcel } from './exporter.js';
import type { CheckResult, BatchCheckResult, MappingRule, DeptStat, HighRiskWarning, Patient } from './types.js';

// 版本信息
const VERSION = '1.0.0';

// 创建 CLI 程序
const program = new Command();

program
  .name('archivist-wizard')
  .description('归档完整性逆向推断引擎 - 自动推断病历文书应备清单并比对实际归档')
  .version(VERSION);

/**
 * 格式化输出检查结果（文本格式）
 */
function formatCheckResult(result: CheckResult): string {
  const lines: string[] = [];
  const completionPercent = (result.completionRate * 100).toFixed(1);

  lines.push('');
  lines.push('═'.repeat(60));
  lines.push(`患者ID: ${result.patientId}`);
  if (result.patientName) {
    lines.push(`患者姓名: ${result.patientName}`);
  }
  if (result.drgCode) {
    lines.push(`DRG: ${result.drgCode}`);
  }
  if (result.surgeries && result.surgeries.length > 0) {
    lines.push(`手术: ${result.surgeries.join(', ')}`);
  }
  lines.push('─'.repeat(60));
  lines.push(`推断应备文书: ${result.inferredCount} 项`);
  lines.push(`实际归档文书: ${result.actualCount} 项`);
  lines.push(`缺失文书: ${result.missingCount} 项`);
  lines.push(`完成率: ${completionPercent}%`);
  lines.push('═'.repeat(60));

  if (result.missingDocuments.length > 0) {
    lines.push('');
    lines.push('【缺失文书清单】');
    for (const doc of result.missingDocuments) {
      lines.push(`  ⚠ ${doc.docName} (${doc.docType})`);
      if (doc.remark) {
        lines.push(`    备注: ${doc.remark}`);
      }
      if (doc.alternatives && doc.alternatives.length > 0) {
        lines.push(`    可接受替代: ${doc.alternatives.join(', ')}`);
      }
    }
  } else {
    lines.push('');
    lines.push('✅ 所有应备文书均已归档');
  }

  lines.push('');
  return lines.join('\n');
}

/**
 * 格式化批量检查结果（文本格式）
 */
function formatBatchResult(result: BatchCheckResult): string {
  const lines: string[] = [];
  const completionPercent = (result.overallCompletionRate * 100).toFixed(1);

  lines.push('');
  lines.push('═'.repeat(60));
  lines.push('批量检查汇总报告');
  lines.push('─'.repeat(60));
  lines.push(`检查时间: ${result.checkedAt}`);
  lines.push(`总患者数: ${result.totalPatients}`);
  lines.push(`总体完成率: ${completionPercent}%`);
  lines.push(`平均缺失文书数: ${result.averageMissingCount.toFixed(1)} 项`);
  lines.push('═'.repeat(60));

  // 科室维度统计（当 --by-dept 时显示）
  if (result.deptStats && result.deptStats.length > 0) {
    lines.push('');
    lines.push('【科室维度缺失率排名】');
    lines.push('─'.repeat(60));
    lines.push('  科室              患者数    缺失率    缺失文书数');
    lines.push('─'.repeat(60));
    for (const dept of result.deptStats) {
      const missingRatePercent = (dept.missingRate * 100).toFixed(1);
      const deptName = dept.dept.padEnd(14).slice(0, 14);
      lines.push(`  ${deptName}  ${String(dept.patientCount).padStart(6)}  ${missingRatePercent.padStart(6)}%  ${String(dept.missingCount).padStart(10)}`);
    }
    lines.push('─'.repeat(60));
  }

  // 缺失文书类型排名
  if (result.missingTypeRanking && result.missingTypeRanking.length > 0) {
    lines.push('');
    lines.push('【缺失文书类型排名 TOP10】');
    for (let i = 0; i < Math.min(result.missingTypeRanking.length, 10); i++) {
      const item = result.missingTypeRanking[i];
      const ratioPercent = (item.missingRatio * 100).toFixed(1);
      lines.push(`  ${i + 1}. ${item.docName}: ${item.missingCount} 次 (${ratioPercent}%)`);
    }
  }

  // 高风险预警
  if (result.highRiskWarnings && result.highRiskWarnings.length > 0) {
    lines.push('');
    lines.push('【高风险预警】');
    for (const warning of result.highRiskWarnings) {
      const severityIcon = warning.severity === 'critical' ? '🔴' : '🟡';
      // 根据 patientId 是否为空判断是科室级别还是患者级别预警
      if (warning.patientId) {
        lines.push(`  ${severityIcon} [${warning.severity.toUpperCase()}] 患者 ${warning.patientId}`);
      } else {
        lines.push(`  ${severityIcon} [${warning.severity.toUpperCase()}] 科室 ${warning.dept}`);
      }
      lines.push(`     缺失率: ${(warning.missingRate * 100).toFixed(1)}% (${warning.missingCount} 项)`);
      if (warning.dept) {
        lines.push(`     科室: ${warning.dept}`);
      }
      lines.push(`     原因: ${warning.reason}`);
    }
  }

  lines.push('');
  return lines.join('\n');
}

/**
 * check 命令：单患者/单次检查
 */
program
  .command('check <patient-data> <archive-data>')
  .description('检查单个患者的归档完整性')
  .option('--mapping <path>', '自定义规则映射表路径')
  .option('--output <path>', '输出文件路径')
  .option('--format <type>', '输出格式: json, text', 'text')
  .action(async (patientData: string, archiveData: string, options: { mapping?: string; output?: string; format?: string }) => {
    try {
      // 加载规则映射表
      const ruleLoader = new RuleMappingLoader();
      ruleLoader.loadDefaultMapping();
      if (options.mapping) {
        ruleLoader.loadCustomMapping(options.mapping);
      }
      const rules = ruleLoader.getRules();

      // 读取患者数据
      const patientReader = new PatientReader();
      let patients;
      if (patientData.endsWith('.json')) {
        patients = await patientReader.readFromJSON(patientData);
      } else if (patientData.endsWith('.csv')) {
        patients = await patientReader.readFromCSV(patientData);
      } else {
        // 尝试作为目录处理
        patients = await patientReader.readFromDirectory(patientData);
      }

      if (patients.length === 0) {
        console.error('[ERROR] 未读取到任何患者数据');
        process.exit(1);
      }

      // 读取归档数据
      const archiveReader = new ArchiveReader();
      let archives;
      if (archiveData.endsWith('.json')) {
        archives = await archiveReader.readFromJSON(archiveData);
      } else if (archiveData.endsWith('.csv')) {
        archives = await archiveReader.readFromCSV(archiveData);
      } else {
        archives = await archiveReader.readFromDirectory(archiveData);
      }

      // 构建归档索引
      const archiveIndex = archiveReader.buildArchiveIndex(patients, archives);

      // 执行推断检查
      const engine = new InferenceEngine();
      const results: CheckResult[] = [];

      for (const patient of patients) {
        const result = engine.infer(patient, rules, archiveIndex);
        results.push(result);
      }

      // 输出结果
      const outputFormat = options.format || 'text';
      let output: string;

      if (outputFormat === 'json') {
        output = JSON.stringify(results, null, 2);
      } else {
        output = results.map(r => formatCheckResult(r)).join('\n');
      }

      // 输出到文件或控制台
      if (options.output) {
        fs.writeFileSync(options.output, output, 'utf-8');
        console.log(`[INFO] 结果已输出到: ${options.output}`);
      } else {
        console.log(output);
      }

      // 返回退出码：有缺失文书则返回非零
      const hasMissing = results.some(r => r.missingCount > 0);
      process.exit(hasMissing ? 1 : 0);
    } catch (error) {
      console.error('[ERROR] 检查失败:', (error as Error).message);
      process.exit(1);
    }
  });

/**
 * batch 命令：批量检查
 */
program
  .command('batch <patient-dir> <archive-dir>')
  .description('批量检查多个患者的归档完整性')
  .option('--mapping <path>', '自定义规则映射表路径')
  .option('--output <path>', '输出文件路径')
  .option('--format <type>', '输出格式: json, text, csv', 'text')
  .option('--by-dept', '按科室维度聚合统计')
  .option('--warning-threshold <rate>', '高风险预警阈值 (0-1)', '0.3')
  .option('--export-csv <path>', '导出结果为 CSV 文件')
  .option('--export-excel <path>', '导出结果为 Excel 文件')
  .action(async (patientDir: string, archiveDir: string, options: { mapping?: string; output?: string; format?: string; byDept?: boolean; warningThreshold?: string; exportCsv?: string; exportExcel?: string }) => {
    try {
      // 加载规则映射表
      const ruleLoader = new RuleMappingLoader();
      ruleLoader.loadDefaultMapping();
      if (options.mapping) {
        ruleLoader.loadCustomMapping(options.mapping);
      }
      const rules = ruleLoader.getRules();

      // 读取患者数据
      const patientReader = new PatientReader();
      const patients = await patientReader.readFromDirectory(patientDir);

      if (patients.length === 0) {
        console.error('[ERROR] 未读取到任何患者数据');
        process.exit(1);
      }

      // 读取归档数据
      const archiveReader = new ArchiveReader();
      const archives = await archiveReader.readFromDirectory(archiveDir);

      // 构建归档索引
      const archiveIndex = archiveReader.buildArchiveIndex(patients, archives);

      // 执行批量推断检查
      const engine = new InferenceEngine();
      const results = engine.inferBatch(patients, rules, archiveIndex);

      // 计算汇总统计
      const totalPatients = results.length;
      const totalInferred = results.reduce((sum, r) => sum + r.inferredCount, 0);
      const totalMissing = results.reduce((sum, r) => sum + r.missingCount, 0);
      const overallCompletionRate = totalInferred > 0 ? (totalInferred - totalMissing) / totalInferred : 1;
      const averageMissingCount = totalMissing / totalPatients;

      // 统计缺失文书类型排名
      const missingTypeMap = new Map<string, { docType: string; docName: string; count: number }>();
      for (const result of results) {
        for (const missing of result.missingDocuments) {
          const existing = missingTypeMap.get(missing.docType);
          if (existing) {
            existing.count++;
          } else {
            missingTypeMap.set(missing.docType, {
              docType: missing.docType,
              docName: missing.docName,
              count: 1
            });
          }
        }
      }

      const missingTypeRanking = Array.from(missingTypeMap.values())
        .map(item => ({
          docType: item.docType,
          docName: item.docName,
          missingCount: item.count,
          missingRatio: item.count / totalPatients
        }))
        .sort((a, b) => b.missingCount - a.missingCount);

      // 按科室统计（当 --by-dept 时启用）
      let deptStats: DeptStat[] = [];
      if (options.byDept) {
        // 按科室聚合
        const deptMap = new Map<string, { patientCount: number; totalInferred: number; totalMissing: number; missingCounts: number[] }>();

        for (const r of results) {
          // 优先使用 CheckResult 中的 dept 字段（已从 Patient 数据传入）
          // 若无 dept，使用 "未知科室"
          const dept = r.dept || '未知科室';

          const existing = deptMap.get(dept) || { patientCount: 0, totalInferred: 0, totalMissing: 0, missingCounts: [] };
          existing.patientCount++;
          existing.totalInferred += r.inferredCount;
          existing.totalMissing += r.missingCount;
          existing.missingCounts.push(r.missingCount);
          deptMap.set(dept, existing);
        }

        // 计算科室统计
        deptStats = Array.from(deptMap.entries())
          .map(([dept, data]) => {
            const completionRate = data.totalInferred > 0
              ? (data.totalInferred - data.totalMissing) / data.totalInferred
              : 1;
            return {
              dept,
              patientCount: data.patientCount,
              completionRate,
              missingRate: 1 - completionRate,
              missingCount: data.totalMissing
            };
          })
          .sort((a, b) => b.missingRate - a.missingRate); // 按缺失率降序
      }

      // 高风险预警（基于科室缺失率）
      const warningThreshold = parseFloat(options.warningThreshold || '0.3');
      const highRiskWarnings: HighRiskWarning[] = [];

      if (options.byDept && deptStats.length > 0) {
        // 按科室维度预警
        for (const deptStat of deptStats) {
          if (deptStat.missingRate >= warningThreshold) {
            highRiskWarnings.push({
              patientId: '', // 科室级别预警，不针对单个患者
              dept: deptStat.dept,
              missingRate: deptStat.missingRate,
              missingCount: deptStat.missingCount,
              severity: deptStat.missingRate >= 0.5 ? 'critical' : 'warn',
              reason: `科室 "${deptStat.dept}" 缺失率 ${(deptStat.missingRate * 100).toFixed(1)}%，超过预警阈值 ${(warningThreshold * 100).toFixed(0)}%，涉及 ${deptStat.patientCount} 名患者`
            });
          }
        }
      } else {
        // 按患者维度预警（当未启用 --by-dept 时）
        for (const r of results) {
          if (r.completionRate < (1 - warningThreshold)) {
            highRiskWarnings.push({
              patientId: r.patientId,
              dept: r.dept || '未知科室',
              missingRate: 1 - r.completionRate,
              missingCount: r.missingCount,
              severity: (1 - r.completionRate) >= 0.5 ? 'critical' : 'warn',
              reason: `患者 ${r.patientId} 缺失 ${r.missingCount} 项文书，完成率仅 ${(r.completionRate * 100).toFixed(1)}%`
            });
          }
        }
      }

      // 批量检查结果
      const batchResult: BatchCheckResult = {
        checkedAt: new Date().toISOString(),
        totalPatients,
        overallCompletionRate,
        averageMissingCount,
        patients: results,
        deptStats,
        missingTypeRanking,
        highRiskWarnings
      };

      // 导出 CSV/Excel 文件
      if (options.exportCsv) {
        try {
          exportBatchToCSV(batchResult, options.exportCsv);
          console.log(`[INFO] CSV 导出成功: ${options.exportCsv}`);
        } catch (error) {
          console.error(`[ERROR] CSV 导出失败: ${(error as Error).message}`);
        }
      }
      if (options.exportExcel) {
        try {
          exportBatchToExcel(batchResult, options.exportExcel);
          console.log(`[INFO] Excel 导出成功: ${options.exportExcel}`);
        } catch (error) {
          console.error(`[ERROR] Excel 导出失败: ${(error as Error).message}`);
        }
      }

      // 输出结果
      const outputFormat = options.format || 'text';
      let output: string;

      if (outputFormat === 'json') {
        output = JSON.stringify(batchResult, null, 2);
      } else if (outputFormat === 'csv') {
        // CSV 格式：每个患者一行
        const csvLines = ['patientId,inferredCount,actualCount,missingCount,completionRate'];
        for (const r of results) {
          csvLines.push(`${r.patientId},${r.inferredCount},${r.actualCount},${r.missingCount},${r.completionRate.toFixed(4)}`);
        }
        output = csvLines.join('\n');
      } else {
        output = formatBatchResult(batchResult);
        // 文本格式下也输出每个患者的详情
        output += '\n【各患者检查详情】\n';
        for (const r of results) {
          output += formatCheckResult(r);
        }
      }

      // 输出到文件或控制台
      if (options.output) {
        fs.writeFileSync(options.output, output, 'utf-8');
        console.log(`[INFO] 结果已输出到: ${options.output}`);
      } else {
        console.log(output);
      }

      // 返回退出码
      process.exit(highRiskWarnings.length > 0 ? 1 : 0);
    } catch (error) {
      console.error('[ERROR] 批量检查失败:', (error as Error).message);
      process.exit(1);
    }
  });

/**
 * report 命令：生成 HTML 报告
 */
program
  .command('report <result-json>')
  .description('从 check/batch 输出的 JSON 结果生成 HTML 可视化报告')
  .option('--output <path>', '输出文件路径', 'output.html')
  .option('--template <path>', '自定义 HTML 模板路径 (EJS)')
  .option('--open', '生成后自动用浏览器打开')
  .action(async (resultJson: string, options: { output?: string; template?: string; open?: boolean }) => {
    try {
      // 读取 JSON 结果文件
      if (!fs.existsSync(resultJson)) {
        console.error(`[ERROR] 结果文件不存在: ${resultJson}`);
        process.exit(1);
      }

      const content = fs.readFileSync(resultJson, 'utf-8');
      const data = JSON.parse(content);

      // 使用 HtmlReportGenerator 生成 HTML 报告
      const generator = new HtmlReportGenerator({ template: options.template });
      let htmlReport: string;

      // 判断是单患者结果还是批量结果
      // check 命令输出 CheckResult[]（数组），batch 命令输出 BatchCheckResult（有 patients 字段）
      if (Array.isArray(data)) {
        // 将 CheckResult[] 转换为 BatchCheckResult
        const checkResults = data as CheckResult[];
        const totalInferred = checkResults.reduce((sum, r) => sum + r.inferredCount, 0);
        const totalMissing = checkResults.reduce((sum, r) => sum + r.missingCount, 0);
        const overallCompletionRate = totalInferred > 0 ? (totalInferred - totalMissing) / totalInferred : 1;
        const batchResult: BatchCheckResult = {
          checkedAt: new Date().toISOString(),
          totalPatients: checkResults.length,
          overallCompletionRate,
          averageMissingCount: totalMissing / checkResults.length,
          patients: checkResults
        };
        htmlReport = generator.generateBatchReport(batchResult, options.template);
      } else if ('patients' in data) {
        htmlReport = generator.generateBatchReport(data as BatchCheckResult, options.template);
      } else {
        htmlReport = generator.generateCheckReport(data as CheckResult, options.template);
      }

      // 输出到文件
      const outputPath = options.output || 'output.html';
      fs.writeFileSync(outputPath, htmlReport, 'utf-8');
      console.log(`[INFO] HTML 报告已生成: ${outputPath}`);

      // 自动打开浏览器
      if (options.open) {
        const openCommand = process.platform === 'win32' ? 'start' : 'open';
        require('child_process').exec(`${openCommand} "${outputPath}"`);
      }
    } catch (error) {
      console.error('[ERROR] 生成报告失败:', (error as Error).message);
      process.exit(1);
    }
  });

/**
 * import-mapping 命令：导入自定义规则映射表
 */
program
  .command('import-mapping <mapping-file>')
  .description('验证并导入自定义规则映射表')
  .option('--output <path>', '输出合并后的完整规则表路径')
  .option('--merge', '与默认规则合并（默认覆盖）', false)
  .action(async (mappingFile: string, options: { output?: string; merge?: boolean }) => {
    try {
      if (!fs.existsSync(mappingFile)) {
        console.error(`[ERROR] 映射文件不存在: ${mappingFile}`);
        process.exit(1);
      }

      // 读取自定义映射文件
      const content = fs.readFileSync(mappingFile, 'utf-8');
      const customData = JSON.parse(content);

      if (!customData.rules || !Array.isArray(customData.rules)) {
        console.error('[ERROR] 映射文件格式错误：缺少 rules 数组');
        process.exit(1);
      }

      const customRules = customData.rules as MappingRule[];

      // 验证自定义规则
      const ruleLoader = new RuleMappingLoader();
      const validationErrors = ruleLoader.validateRules(customRules);

      if (validationErrors.length > 0) {
        console.error('[ERROR] 自定义规则验证失败:');
        for (const error of validationErrors) {
          console.error(`  - ${error}`);
        }
        process.exit(1);
      }

      console.log(`[INFO] 自定义规则验证通过: ${customRules.length} 条规则`);

      // 与默认规则合并
      let finalRules: MappingRule[];
      if (options.merge) {
        ruleLoader.loadDefaultMapping();
        const defaultRules = ruleLoader.getRules();
        finalRules = ruleLoader.mergeRules(defaultRules, customRules);
        console.log(`[INFO] 已合并默认规则，当前共 ${finalRules.length} 条规则`);
      } else {
        finalRules = customRules;
      }

      // 输出到文件或控制台
      const outputContent = JSON.stringify({ rules: finalRules, metadata: { merged: options.merge, count: finalRules.length } }, null, 2);

      if (options.output) {
        fs.writeFileSync(options.output, outputContent, 'utf-8');
        console.log(`[INFO] 规则表已输出到: ${options.output}`);
      } else {
        console.log(outputContent);
      }
    } catch (error) {
      console.error('[ERROR] 导入映射表失败:', (error as Error).message);
      process.exit(1);
    }
  });

/**
 * watch 命令：目录监听自动检查
 */
program
  .command('watch <patient-dir> <archive-dir>')
  .description('监听患者数据和归档数据目录，自动触发增量检查')
  .option('--mapping <path>', '自定义规则映射表路径')
  .option('--debounce <ms>', '防抖毫秒数 (ms)', '2000')
  .option('--warning-threshold <rate>', '高风险预警阈值 (0-1)', '0.3')
  .action(async (patientDir: string, archiveDir: string, options: { mapping?: string; debounce?: string; warningThreshold?: string }) => {
    // 验证目录存在
    if (!fs.existsSync(patientDir)) {
      console.error(`[ERROR] 患者数据目录不存在: ${patientDir}`);
      process.exit(1);
    }
    if (!fs.existsSync(archiveDir)) {
      console.error(`[ERROR] 归档数据目录不存在: ${archiveDir}`);
      process.exit(1);
    }

    const debounceMs = parseInt(options.debounce || '2000', 10);
    const warningThreshold = parseFloat(options.warningThreshold || '0.3');

    // 初始化组件
    const ruleLoader = new RuleMappingLoader();
    ruleLoader.loadDefaultMapping();
    if (options.mapping) {
      ruleLoader.loadCustomMapping(options.mapping);
    }
    const rules = ruleLoader.getRules();

    const patientReader = new PatientReader();
    const archiveReader = new ArchiveReader();
    const engine = new InferenceEngine();

    // 已处理的文件记录（用于增量检查）
    const processedPatientFiles = new Set<string>();
    const processedArchiveFiles = new Set<string>();

    // 记录启动时间
    const startTime = new Date().toLocaleTimeString('zh-CN');

    console.log('');
    console.log('═'.repeat(60));
    console.log('归档完整性逆向推断引擎 - 目录监听模式');
    console.log('═'.repeat(60));
    console.log(`监听患者目录: ${patientDir}`);
    console.log(`监听归档目录: ${archiveDir}`);
    console.log(`防抖时间: ${debounceMs}ms`);
    console.log(`预警阈值: ${(warningThreshold * 100).toFixed(0)}%`);
    console.log(`启动时间: ${startTime}`);
    console.log('═'.repeat(60));
    console.log('按 q 或 Ctrl+C 退出监听');
    console.log('═'.repeat(60));
    console.log('');

    /**
     * 执行增量检查（仅检查新增/修改的患者）
     */
    async function runIncrementalCheck(changedFiles: string[], type: 'patient' | 'archive'): Promise<void> {
      const timestamp = new Date().toLocaleTimeString('zh-CN');
      console.log(`\n[${timestamp}] 检测到 ${type === 'patient' ? '患者' : '归档'}文件变化: ${changedFiles.join(', ')}`);

      try {
        let patients: Patient[] = [];
        let archives;

        if (type === 'patient') {
          // 重新加载所有患者数据（因为可能有依赖关系）
          patients = await patientReader.readFromDirectory(patientDir);
        }

        // 重新加载归档数据
        if (archiveDir.endsWith('.json') || archiveDir.endsWith('.csv')) {
          archives = archiveDir.endsWith('.json')
            ? await archiveReader.readFromJSON(archiveDir)
            : await archiveReader.readFromCSV(archiveDir);
        } else {
          archives = await archiveReader.readFromDirectory(archiveDir);
        }

        // 如果是患者变化，只检查变化文件对应的患者
        let patientsToCheck: Patient[];
        if (type === 'patient') {
          // 重新读取目录中所有患者（更可靠的方式）
          patientsToCheck = patients;
        } else {
          // 归档变化时，重新检查所有患者
          patients = await patientReader.readFromDirectory(patientDir);
          patientsToCheck = patients;
        }

        if (patientsToCheck.length === 0) {
          console.log(`[${timestamp}] 未读取到患者数据，跳过检查`);
          return;
        }

        // 构建归档索引
        const archiveIndex = archiveReader.buildArchiveIndex(patientsToCheck, archives);

        // 执行检查
        const results = engine.inferBatch(patientsToCheck, rules, archiveIndex);

        // 筛选有缺失的患者
        const patientsWithMissing = results.filter(r => r.missingCount > 0);
        const completePatients = results.filter(r => r.missingCount === 0);

        console.log(`[${timestamp}] 检查完成:`);
        console.log(`  总患者数: ${results.length}`);
        console.log(`  有缺失文书: ${patientsWithMissing.length}`);
        console.log(`  完整归档: ${completePatients.length}`);

        // 输出有缺失的患者详情
        if (patientsWithMissing.length > 0) {
          console.log('');
          console.log(`  【缺失文书患者清单】`);
          for (const r of patientsWithMissing.slice(0, 10)) {
            const completionPercent = (r.completionRate * 100).toFixed(1);
            const statusIcon = r.completionRate < (1 - warningThreshold) ? '🔴' : '🟡';
            console.log(`  ${statusIcon} ${r.patientId}: 缺失 ${r.missingCount} 项 (完成率 ${completionPercent}%)`);
          }
          if (patientsWithMissing.length > 10) {
            console.log(`  ... 还有 ${patientsWithMissing.length - 10} 名患者有缺失文书`);
          }
        }

        // 高风险预警
        const highRisk = patientsWithMissing.filter(r => (1 - r.completionRate) >= warningThreshold);
        if (highRisk.length > 0) {
          console.log('');
          console.log(`  【高风险预警】缺失率超过 ${(warningThreshold * 100).toFixed(0)}% 的患者:`);
          for (const r of highRisk.slice(0, 5)) {
            console.log(`  🔴 ${r.patientId}: 缺失率 ${((1 - r.completionRate) * 100).toFixed(1)}% (${r.missingCount} 项)`);
          }
        }

        console.log('');
      } catch (error) {
        console.error(`[${timestamp}] 检查失败:`, (error as Error).message);
      }
    }

    // 防抖定时器
    let debounceTimer: NodeJS.Timeout | null = null;
    let pendingPatientChanges: string[] = [];
    let pendingArchiveChanges: string[] = [];

    // 创建文件监听器
    const watcher: FSWatcher = chokidar.watch([patientDir, archiveDir], {
      persistent: true,
      ignoreInitial: false, // 初始扫描不触发事件
      awaitWriteFinish: {
        stabilityThreshold: 500,
        pollInterval: 100
      }
    });

    // 患者文件变化处理
    watcher.on('add', (filePath: string) => {
      if (filePath.endsWith('.csv') || filePath.endsWith('.json')) {
        const dir = path.dirname(filePath);
        const isPatientDir = dir === path.resolve(patientDir) || dir.startsWith(path.resolve(patientDir));
        if (isPatientDir) {
          pendingPatientChanges.push(filePath);
          processedPatientFiles.add(filePath);
        } else {
          pendingArchiveChanges.push(filePath);
          processedArchiveFiles.add(filePath);
        }
        scheduleCheck();
      }
    });

    watcher.on('change', (filePath: string) => {
      if (filePath.endsWith('.csv') || filePath.endsWith('.json')) {
        const dir = path.dirname(filePath);
        const isPatientDir = dir === path.resolve(patientDir) || dir.startsWith(path.resolve(patientDir));
        if (isPatientDir) {
          if (!pendingPatientChanges.includes(filePath)) {
            pendingPatientChanges.push(filePath);
          }
        } else {
          if (!pendingArchiveChanges.includes(filePath)) {
            pendingArchiveChanges.push(filePath);
          }
        }
        scheduleCheck();
      }
    });

    // 移除文件处理
    watcher.on('unlink', (filePath: string) => {
      if (filePath.endsWith('.csv') || filePath.endsWith('.json')) {
        const dir = path.dirname(filePath);
        const isPatientDir = dir === path.resolve(patientDir) || dir.startsWith(path.resolve(patientDir));
        if (isPatientDir) {
          processedPatientFiles.delete(filePath);
        } else {
          processedArchiveFiles.delete(filePath);
        }
        // 触发重新检查
        if (isPatientDir) {
          pendingPatientChanges.push(filePath);
        } else {
          pendingArchiveChanges.push(filePath);
        }
        scheduleCheck();
      }
    });

    // 监听错误
    watcher.on('error', (error: unknown) => {
      const err = error as Error;
      console.error('[ERROR] 监听器错误:', err.message);
    });

    // 防抖调度
    function scheduleCheck(): void {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      debounceTimer = setTimeout(async () => {
        const patientChanges = [...pendingPatientChanges];
        const archiveChanges = [...pendingArchiveChanges];
        pendingPatientChanges = [];
        pendingArchiveChanges = [];

        if (patientChanges.length > 0) {
          await runIncrementalCheck(patientChanges, 'patient');
        } else if (archiveChanges.length > 0) {
          await runIncrementalCheck(archiveChanges, 'archive');
        }
      }, debounceMs);
    }

    // 监听键盘输入
    process.stdin.setRawMode?.(true);
    process.stdin.resume();
    process.stdin.setEncoding('utf8');

    let exiting = false;

    function cleanup(): void {
      if (exiting) return;
      exiting = true;

      console.log('\n\n[INFO] 正在关闭监听器...');

      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }

      watcher.close().then(() => {
        console.log('[INFO] 监听器已关闭');
        process.exit(0);
      }).catch((err: Error) => {
        console.error('[ERROR] 关闭监听器失败:', err.message);
        process.exit(1);
      });
    }

    // Ctrl+C 处理
    process.on('SIGINT', cleanup);

    // 监听 q 键退出
    process.stdin.on('data', (key: string) => {
      if (key === 'q' || key === 'Q') {
        cleanup();
      }
    });

    // 初始全量检查
    console.log('[INFO] 执行初始全量检查...');
    await runIncrementalCheck([], 'patient');

    console.log('[INFO] 监听已启动，等待文件变化...');
  });

// 解析命令行参数
program.parse(process.argv);

// 如果没有提供任何命令，显示帮助
if (process.argv.length === 2) {
  program.help();
}
