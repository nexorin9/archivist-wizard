// 归档完整性逆向推断引擎 - 库主入口
export {
  PatientReader,
} from './patient-reader.js';

export {
  ArchiveReader,
  type ArchiveIndex,
  type DocumentAlias,
  type AliasConfig,
} from './archive-reader.js';

export {
  RuleMappingLoader,
} from './mapping-loader.js';

export {
  InferenceEngine,
} from './inference-engine.js';

export {
  HtmlReportGenerator,
  generateCheckReport,
  generateBatchReport,
} from './report-generator.js';

export type { ReportConfig } from './types.js';

export {
  Logger,
  getLogger,
} from './logger.js';

export {
  exportToCSV,
  exportToExcel,
  exportBatchToCSV,
  exportBatchToExcel,
} from './exporter.js';

// 类型导出
export type {
  Patient,
  DrgRecord,
  SurgeryRecord,
  ArchivedDocument,
  DocumentRequirement,
  MatchCondition,
  MappingRule,
  InferResult,
  CheckResult,
  BatchCheckResult,
  DeptStat,
  MissingTypeRank,
  HighRiskWarning,
  ReaderConfig,
  MappingLoaderConfig,
  CliConfig,
} from './types.js';
