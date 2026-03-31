/**
 * 归档完整性逆向推断引擎 - 核心类型定义
 * 用于定义患者数据、DRG分组、手术记录、归档文书等核心数据结构
 */

/**
 * DRG分组记录
 * 描述患者住院期间的DRG分组信息
 */
export interface DrgRecord {
  /** DRG代码，如 "IU23" */
  code: string;
  /** DRG名称，如 "心脏手术伴冠脉支架植入" */
  name: string;
  /** ADRG（伴_ADRG）代码 */
  adrg?: string;
  /** MDC（主要诊断分类）代码 */
  mdc?: string;
}

/**
 * 手术记录
 * 描述患者住院期间接受的手术操作
 */
export interface SurgeryRecord {
  /** 手术代码，如 "36.06"（冠脉支架植入术） */
  surgeryCode: string;
  /** 手术名称，如 "冠状动脉支架植入术" */
  surgeryName: string;
  /** 手术日期，ISO格式 */
  surgeryDate: string;
  /** 主刀医生 */
  surgeon?: string;
  /** 手术助手 */
  assistant?: string;
}

/**
 * 归档文书
 * 描述患者实际已归档的病历文书
 */
export interface ArchivedDocument {
  /** 文书唯一ID */
  docId: string;
  /** 文书类型代码，如 "consent_stent" */
  docType: string;
  /** 文书名称，如 "支架知情同意书" */
  docName: string;
  /** 文书创建时间，ISO格式 */
  createTime: string;
  /** 文书创建人/科室 */
  creator?: string;
  /** 关联患者ID */
  patientId: string;
}

/**
 * 文书要求
 * 描述针对某类患者应备的文书清单
 */
export interface DocumentRequirement {
  /** 文书类别，如 "consent"（知情同意类）、"record"（病程记录类） */
  category: string;
  /** 是否为必须文书 */
  required: true;
  /** 文书类型标识 */
  docType: string;
  /** 文书名称 */
  docName: string;
  /** 替代文书类型（当主文书缺失但替代文书存在时，视为满足要求） */
  alternatives?: string[];
  /** 备注说明 */
  remark?: string;
}

/**
 * 规则匹配条件
 * 定义触发文书要求的条件
 */
export interface MatchCondition {
  /**
   * 匹配类型
   * - drgPrefix: DRG代码前缀匹配（如 "IU" 匹配所有 IU* 开头的DRG）
   * - surgeryCode: 手术代码精确匹配
   * - orderCode: 医嘱代码模糊匹配（支持前缀匹配）
   */
  matchType: 'drgPrefix' | 'surgeryCode' | 'orderCode';
  /** 匹配值 */
  value: string;
  /** 匹配说明，如 "心脏手术类" */
  description?: string;
}

/**
 * 映射规则
 * 定义DRG/手术/医嘱到文书要求的映射关系
 */
export interface MappingRule {
  /** 规则唯一标识 */
  ruleId: string;
  /** 规则名称 */
  name: string;
  /** 匹配条件数组（AND关系，所有条件都满足时才触发） */
  conditions: MatchCondition[];
  /** 满足条件后需要的文书要求 */
  requirements: DocumentRequirement[];
  /**
   * 优先级（数字越大优先级越高）
   * 当多条规则冲突时，高优先级规则优先生效
   */
  priority: number;
  /** 规则描述 */
  description?: string;
  /** 规则是否启用 */
  enabled?: boolean;
}

/**
 * 推断结果
 * 单个患者的文书推断结果
 */
export interface InferResult {
  /** 患者ID */
  patientId: string;
  /** 患者姓名 */
  patientName?: string;
  /** 住院日期 */
  admissionDate: string;
  /** 出院日期 */
  dischargeDate?: string;
  /** DRG信息 */
  drg?: DrgRecord;
  /** 手术记录数组 */
  surgeries: SurgeryRecord[];
  /** 关键医嘱代码数组 */
  criticalOrders: string[];
  /** 推断出的应备文书清单 */
  inferredRequirements: DocumentRequirement[];
  /** 实际归档文书 */
  actualDocuments: ArchivedDocument[];
  /** 缺失文书清单 */
  missingDocuments: DocumentRequirement[];
}

/**
 * 检查结果
 * 单个患者的完整检查结果（包含推断和比对）
 */
export interface CheckResult {
  /** 患者ID */
  patientId: string;
  /** 患者姓名 */
  patientName?: string;
  /** 科室 */
  dept?: string;
  /** 推断的应备文书总数 */
  inferredCount: number;
  /** 实际归档文书总数 */
  actualCount: number;
  /** 缺失文书数量 */
  missingCount: number;
  /** 归档完成率（0-1） */
  completionRate: number;
  /** 推断的应备文书清单 */
  inferredRequirements: DocumentRequirement[];
  /** 实际归档文书列表 */
  actualDocuments: ArchivedDocument[];
  /** 缺失文书详情 */
  missingDocuments: DocumentRequirement[];
  /** 检查时间 */
  checkedAt: string;
  /** 关联的DRG代码 */
  drgCode?: string;
  /** 关联的手术列表 */
  surgeries?: string[];
}

/**
 * 批量检查汇总结果
 */
export interface BatchCheckResult {
  /** 检查时间 */
  checkedAt: string;
  /** 总患者数 */
  totalPatients: number;
  /** 总体完成率 */
  overallCompletionRate: number;
  /** 平均缺失文书数 */
  averageMissingCount: number;
  /** 各患者检查结果 */
  patients: CheckResult[];
  /** 按科室统计的缺失率 */
  deptStats?: DeptStat[];
  /** 缺失文书类型排名 */
  missingTypeRanking?: MissingTypeRank[];
  /** 高风险预警列表 */
  highRiskWarnings?: HighRiskWarning[];
}

/**
 * 科室统计
 */
export interface DeptStat {
  /** 科室名称 */
  dept: string;
  /** 患者数 */
  patientCount: number;
  /** 完成率 */
  completionRate: number;
  /** 缺失率 */
  missingRate: number;
  /** 缺失文书数 */
  missingCount: number;
}

/**
 * 缺失文书类型排名
 */
export interface MissingTypeRank {
  /** 文书类型 */
  docType: string;
  /** 文书名称 */
  docName: string;
  /** 缺失次数 */
  missingCount: number;
  /** 缺失占比（0-1） */
  missingRatio: number;
}

/**
 * 高风险预警
 */
export interface HighRiskWarning {
  /** 患者ID */
  patientId: string;
  /** 科室 */
  dept?: string;
  /** 缺失率 */
  missingRate: number;
  /** 缺失文书数 */
  missingCount: number;
  /** 预警级别：warn（警告）/critical（严重） */
  severity: 'warn' | 'critical';
  /** 预警原因 */
  reason: string;
}

/**
 * 患者基础数据
 * 用于数据读取和标准化
 */
export interface Patient {
  /** 患者ID（住院号） */
  patientId: string;
  /** 患者姓名 */
  name?: string;
  /** 入院日期，ISO格式 */
  admissionDate: string;
  /** 出院日期，ISO格式 */
  dischargeDate?: string;
  /** DRG分组信息 */
  drg?: DrgRecord;
  /** 手术记录数组 */
  surgeries: SurgeryRecord[];
  /** 关键医嘱代码数组（如化疗、输血、麻醉等） */
  criticalOrders: string[];
  /** 实际归档的文书数组 */
  archivedDocuments: ArchivedDocument[];
  /** 主治医生 */
  doctor?: string;
  /** 科室 */
  dept?: string;
}

/**
 * CSV/JSON读取器配置
 */
export interface ReaderConfig {
  /** 列映射配置（CSV时使用） */
  columnMapping?: Record<string, string>;
  /** 是否跳过空行 */
  skipEmptyRows?: boolean;
  /** 日期格式 */
  dateFormat?: string;
}

/**
 * 规则加载器配置
 */
export interface MappingLoaderConfig {
  /** 默认规则映射表路径 */
  defaultMappingPath?: string;
  /** 自定义规则映射表路径 */
  customMappingPath?: string;
  /** 是否启用规则验证 */
  validateRules?: boolean;
}

/**
 * CLI全局配置
 */
export interface CliConfig {
  /** 输出格式：json | text | html */
  format: 'json' | 'text' | 'html';
  /** 输出文件路径 */
  output?: string;
  /** 规则映射表路径 */
  mapping?: string;
  /** 日志级别 */
  logLevel?: 'debug' | 'info' | 'warn' | 'error';
}

/**
 * 报告生成配置
 */
export interface ReportConfig {
  /** 报告标题 */
  title?: string;
  /** 模板路径 */
  template?: string;
  /** 输出文件路径 */
  output?: string;
  /** 是否自动打开浏览器 */
  open?: boolean;
  /** 图表配置 */
  charts?: {
    /** 是否显示完成率仪表盘 */
    showGauge?: boolean;
    /** 是否显示缺失类型排名 */
    showMissingRanking?: boolean;
    /** 是否显示科室缺失率 */
    showDeptStats?: boolean;
  };
}
