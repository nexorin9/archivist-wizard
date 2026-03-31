/**
 * 归档完整性逆向推断引擎 - 结果导出模块
 * 支持将检查结果导出为 CSV 和 Excel 格式
 */

import * as fs from 'fs';
import * as path from 'path';
import type { CheckResult, BatchCheckResult } from './types.js';
import * as XLSX from 'xlsx';

/**
 * CSV 导出字段
 */
interface ExportCsvRow {
  patientId: string;
  dept?: string;
  inferredCount: number;
  actualCount: number;
  missingCount: number;
  missingRate: number;
  missingTypes: string;
}

/**
 * 将检查结果数组导出为 CSV 文件
 * @param results 检查结果数组
 * @param filePath 输出文件路径
 */
export function exportToCSV(results: CheckResult[], filePath: string): void {
  const rows: ExportCsvRow[] = results.map(r => ({
    patientId: r.patientId,
    dept: r.dept || '',
    inferredCount: r.inferredCount,
    actualCount: r.actualCount,
    missingCount: r.missingCount,
    missingRate: Math.round((1 - r.completionRate) * 10000) / 10000, // 保留4位小数
    missingTypes: r.missingDocuments.map(d => d.docName).join('; ')
  }));

  const headers = ['patientId', 'dept', 'inferredCount', 'actualCount', 'missingCount', 'missingRate', 'missingTypes'];
  const csvLines: string[] = [headers.join(',')];

  for (const row of rows) {
    const values = [
      escapeCsvField(row.patientId),
      escapeCsvField(row.dept || ''),
      String(row.inferredCount),
      String(row.actualCount),
      String(row.missingCount),
      String(row.missingRate),
      escapeCsvField(row.missingTypes)
    ];
    csvLines.push(values.join(','));
  }

  // 确保目录存在
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  fs.writeFileSync(filePath, '\ufeff' + csvLines.join('\n'), 'utf-8'); // \ufeff 是 BOM，用于 Excel 正确识别 UTF-8
}

/**
 * 将检查结果数组导出为 Excel 文件
 * @param results 检查结果数组
 * @param filePath 输出文件路径
 */
export function exportToExcel(results: CheckResult[], filePath: string): void {
  const rows = results.map(r => ({
    '患者ID': r.patientId,
    '科室': r.dept || '',
    'DRG代码': r.drgCode || '',
    '手术': (r.surgeries || []).join('; '),
    '推断文书数': r.inferredCount,
    '实际归档数': r.actualCount,
    '缺失文书数': r.missingCount,
    '完成率': `${(r.completionRate * 100).toFixed(1)}%`,
    '缺失率': `${((1 - r.completionRate) * 100).toFixed(1)}%`,
    '缺失文书类型': r.missingDocuments.map(d => d.docName).join('; ')
  }));

  // 创建工作簿
  const wb = XLSX.utils.book_new();

  // 创建工作表（患者详情）
  const wsPatient = XLSX.utils.json_to_sheet(rows);

  // 设置列宽
  const colWidths = [
    { wch: 12 },  // 患者ID
    { wch: 10 },  // 科室
    { wch: 10 },  // DRG代码
    { wch: 25 },  // 手术
    { wch: 10 },  // 推断文书数
    { wch: 10 },  // 实际归档数
    { wch: 10 },  // 缺失文书数
    { wch: 10 },  // 完成率
    { wch: 10 },  // 缺失率
    { wch: 40 }   // 缺失文书类型
  ];
  setCols(wsPatient, colWidths);

  XLSX.utils.book_append_sheet(wb, wsPatient, '患者详情');

  // 如果有汇总信息，创建汇总表
  if (results.length > 0) {
    const totalInferred = results.reduce((sum, r) => sum + r.inferredCount, 0);
    const totalActual = results.reduce((sum, r) => sum + r.actualCount, 0);
    const totalMissing = results.reduce((sum, r) => sum + r.missingCount, 0);
    const overallRate = totalInferred > 0 ? (totalActual / totalInferred) : 1;

    const summaryRows = [
      { '指标': '总患者数', '数值': results.length },
      { '指标': '推断应备文书总数', '数值': totalInferred },
      { '指标': '实际归档文书总数', '数值': totalActual },
      { '指标': '缺失文书总数', '数值': totalMissing },
      { '指标': '总体完成率', '数值': `${(overallRate * 100).toFixed(1)}%` },
      { '指标': '平均缺失文书数', '数值': (totalMissing / results.length).toFixed(1) }
    ];

    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
    setCols(wsSummary, [{ wch: 15 }, { wch: 15 }]);

    XLSX.utils.book_append_sheet(wb, wsSummary, '汇总信息');
  }

  // 确保目录存在
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  // 写入文件
  XLSX.writeFile(wb, filePath, { bookType: 'xlsx' });
}

/**
 * 导出批量检查结果为 CSV
 * @param batchResult 批量检查结果
 * @param filePath 输出文件路径
 */
export function exportBatchToCSV(batchResult: BatchCheckResult, filePath: string): void {
  exportToCSV(batchResult.patients, filePath);
}

/**
 * 导出批量检查结果为 Excel
 * @param batchResult 批量检查结果
 * @param filePath 输出文件路径
 */
export function exportBatchToExcel(batchResult: BatchCheckResult, filePath: string): void {
  // 患者详情数据
  const patientRows = batchResult.patients.map(r => ({
    '患者ID': r.patientId,
    '科室': r.dept || '',
    'DRG代码': r.drgCode || '',
    '手术': (r.surgeries || []).join('; '),
    '推断文书数': r.inferredCount,
    '实际归档数': r.actualCount,
    '缺失文书数': r.missingCount,
    '完成率': `${(r.completionRate * 100).toFixed(1)}%`,
    '缺失率': `${((1 - r.completionRate) * 100).toFixed(1)}%`,
    '缺失文书类型': r.missingDocuments.map(d => d.docName).join('; ')
  }));

  // 创建工作簿
  const wb = XLSX.utils.book_new();

  // 患者详情工作表
  const wsPatient = XLSX.utils.json_to_sheet(patientRows);
  const patientColWidths = [
    { wch: 12 }, { wch: 10 }, { wch: 10 }, { wch: 25 },
    { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 40 }
  ];
  setCols(wsPatient, patientColWidths);
  XLSX.utils.book_append_sheet(wb, wsPatient, '患者详情');

  // 汇总信息工作表
  const summaryRows = [
    { '指标': '检查时间', '数值': batchResult.checkedAt },
    { '指标': '总患者数', '数值': batchResult.totalPatients },
    { '指标': '总体完成率', '数值': `${(batchResult.overallCompletionRate * 100).toFixed(1)}%` },
    { '指标': '平均缺失文书数', '数值': batchResult.averageMissingCount.toFixed(1) }
  ];
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  setCols(wsSummary, [{ wch: 15 }, { wch: 25 }]);
  XLSX.utils.book_append_sheet(wb, wsSummary, '汇总信息');

  // 科室统计工作表（如果有）
  if (batchResult.deptStats && batchResult.deptStats.length > 0) {
    const deptRows = batchResult.deptStats.map(d => ({
      '科室': d.dept,
      '患者数': d.patientCount,
      '完成率': `${(d.completionRate * 100).toFixed(1)}%`,
      '缺失率': `${(d.missingRate * 100).toFixed(1)}%`,
      '缺失文书数': d.missingCount
    }));
    const wsDept = XLSX.utils.json_to_sheet(deptRows);
    setCols(wsDept, [{ wch: 15 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 12 }]);
    XLSX.utils.book_append_sheet(wb, wsDept, '科室统计');
  }

  // 高风险预警工作表（如果有）
  if (batchResult.highRiskWarnings && batchResult.highRiskWarnings.length > 0) {
    const warningRows = batchResult.highRiskWarnings.map(w => ({
      '患者ID': w.patientId || '',
      '科室': w.dept || '',
      '缺失率': `${(w.missingRate * 100).toFixed(1)}%`,
      '缺失文书数': w.missingCount,
      '预警级别': w.severity === 'critical' ? '严重' : '警告',
      '预警原因': w.reason
    }));
    const wsWarning = XLSX.utils.json_to_sheet(warningRows);
    setCols(wsWarning, [{ wch: 12 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 10 }, { wch: 50 }]);
    XLSX.utils.book_append_sheet(wb, wsWarning, '高风险预警');
  }

  // 确保目录存在
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  // 写入文件
  XLSX.writeFile(wb, filePath, { bookType: 'xlsx' });
}

/**
 * 设置工作表列宽
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function setCols(ws: any, cols: { wch: number }[]): void {
  ws['!cols'] = cols;
}

/**
 * 转义 CSV 字段
 * 如果字段包含逗号、引号或换行符，需要用双引号包裹
 */
function escapeCsvField(field: string): string {
  if (field.includes(',') || field.includes('"') || field.includes('\n') || field.includes('\r')) {
    return '"' + field.replace(/"/g, '""') + '"';
  }
  return field;
}
