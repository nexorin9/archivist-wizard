/**
 * 归档完整性逆向推断引擎
 * 核心推断逻辑：根据患者数据（DRG、手术、医嘱）逆向推断应备文书清单，
 * 并与实际归档文书比对，输出缺失预警报告
 */

import type {
  Patient,
  MappingRule,
  MatchCondition,
  DocumentRequirement,
  ArchivedDocument,
  CheckResult
} from './types.js';
import type { ArchiveIndex } from './archive-reader.js';
import { log } from './logger.js';

/**
 * 推断引擎
 * 为每个患者推断应备文书清单，并与实际归档比对
 */
export class InferenceEngine {
  /**
   * 执行逆向推断
   * @param patient 患者数据
   * @param rules 规则映射表数组
   * @param archiveIndex 归档文书索引 (patientId -> ArchivedDocument[])
   * @returns 检查结果
   */
  infer(
    patient: Patient,
    rules: MappingRule[],
    archiveIndex: ArchiveIndex
  ): CheckResult {
    log.info(`开始推断患者 ${patient.patientId} 的文书完整性`);

    // 1. 匹配适用规则
    const matchedRules = this.matchRules(patient, rules);
    log.debug(`患者 ${patient.patientId} 匹配到 ${matchedRules.length} 条规则`);

    if (matchedRules.length === 0) {
      log.warn(`患者 ${patient.patientId} 未匹配到任何规则（DRG: ${patient.drg?.code || '无'}, 手术: ${patient.surgeries.length}, 医嘱: ${patient.criticalOrders.length}）`);
    }

    // 2. 收集应备文书要求
    const requirements = this.collectRequirements(matchedRules);
    log.debug(`患者 ${patient.patientId} 推断出 ${requirements.length} 项应备文书`);

    // 3. 获取患者实际归档文书
    const actualDocuments = archiveIndex.get(patient.patientId) || [];
    log.debug(`患者 ${patient.patientId} 实际归档 ${actualDocuments.length} 份文书`);

    // 4. 比对完整性
    const result = this.checkCompleteness(
      patient,
      requirements,
      actualDocuments
    );

    log.info(`患者 ${patient.patientId} 检查完成：推断 ${result.inferredCount} 项，实际归档 ${result.actualCount} 项，缺失 ${result.missingCount} 项，完成率 ${(result.completionRate * 100).toFixed(1)}%`);

    return result;
  }

  /**
   * 批量推断多个患者
   * @param patients 患者数组
   * @param rules 规则映射表数组
   * @param archiveIndex 归档文书索引
   * @returns 检查结果数组
   */
  inferBatch(
    patients: Patient[],
    rules: MappingRule[],
    archiveIndex: ArchiveIndex
  ): CheckResult[] {
    log.info(`开始批量推断 ${patients.length} 个患者的文书完整性`);
    const results = patients.map(patient => this.infer(patient, rules, archiveIndex));

    // 汇总统计
    const totalInferred = results.reduce((sum, r) => sum + r.inferredCount, 0);
    const totalActual = results.reduce((sum, r) => sum + r.actualCount, 0);
    const totalMissing = results.reduce((sum, r) => sum + r.missingCount, 0);
    const avgCompletionRate = results.length > 0
      ? results.reduce((sum, r) => sum + r.completionRate, 0) / results.length
      : 0;

    log.info(`批量推断完成：${results.length} 个患者，推断 ${totalInferred} 项，实际 ${totalActual} 项，缺失 ${totalMissing} 项，平均完成率 ${(avgCompletionRate * 100).toFixed(1)}%`);

    return results;
  }

  /**
   * 匹配患者适用的规则
   * @param patient 患者数据
   * @param rules 规则数组
   * @returns 匹配到的规则
   */
  private matchRules(patient: Patient, rules: MappingRule[]): MappingRule[] {
    return rules.filter(rule => this.doesRuleMatchPatient(patient, rule));
  }

  /**
   * 检查单条规则是否匹配患者
   * 规则：同一 matchType 下的多个条件为 OR 关系，不同 matchType 之间为 AND 关系
   * 例如：DRG前缀=C01 AND (手术代码=36.06 OR 手术代码=36.07)
   */
  private doesRuleMatchPatient(patient: Patient, rule: MappingRule): boolean {
    // 按 matchType 分组
    const conditionGroups = new Map<string, MatchCondition[]>();
    for (const condition of rule.conditions) {
      const existing = conditionGroups.get(condition.matchType) || [];
      existing.push(condition);
      conditionGroups.set(condition.matchType, existing);
    }

    // 每个 matchType 组至少有一个条件满足（AND 关系 between groups）
    for (const [matchType, conditions] of conditionGroups) {
      const groupMatches = conditions.some(condition =>
        this.doesSingleConditionMatch(condition, patient, matchType)
      );
      if (!groupMatches) {
        return false;
      }
    }

    return true;
  }

  /**
   * 检查单个条件是否匹配（给定 matchType）
   */
  private doesSingleConditionMatch(
    condition: MatchCondition,
    patient: Patient,
    matchType: string
  ): boolean {
    switch (matchType) {
      case 'drgPrefix':
        return this.matchDrgPrefix(condition.value, patient);
      case 'surgeryCode':
        return this.matchSurgeryCode(condition.value, patient);
      case 'orderCode':
        return this.matchOrderCode(condition.value, patient);
      default:
        return false;
    }
  }

  /**
   * DRG 前缀匹配
   * 例如 "C01" 匹配 DRG 代码 "C01" 或 "C01A"
   */
  private matchDrgPrefix(prefix: string, patient: Patient): boolean {
    if (!patient.drg?.code) {
      return false;
    }
    return (
      patient.drg.code.startsWith(prefix) ||
      patient.drg.code.toUpperCase() === prefix.toUpperCase()
    );
  }

  /**
   * 手术代码精确匹配
   * 支持带小数点的代码前缀匹配（如 "36.06" 匹配 "36.06"、"36.06x"）
   */
  private matchSurgeryCode(code: string, patient: Patient): boolean {
    if (!patient.surgeries || patient.surgeries.length === 0) {
      return false;
    }
    return patient.surgeries.some(
      surgery =>
        surgery.surgeryCode === code ||
        surgery.surgeryCode.startsWith(code + '.')
    );
  }

  /**
   * 医嘱代码模糊匹配
   * 匹配包含该代码的所有医嘱（双向包含）
   */
  private matchOrderCode(orderCode: string, patient: Patient): boolean {
    if (!patient.criticalOrders || patient.criticalOrders.length === 0) {
      return false;
    }
    const normalizedOrderCode = orderCode.toUpperCase();
    return patient.criticalOrders.some(
      order =>
        order.toUpperCase().includes(normalizedOrderCode) ||
        normalizedOrderCode.includes(order.toUpperCase())
    );
  }

  /**
   * 收集所有匹配规则的文书要求，去重
   * 高优先级规则覆盖低优先级规则
   * @param matchedRules 匹配到的规则数组
   * @returns 去重后的文书要求数组
   */
  private collectRequirements(matchedRules: MappingRule[]): DocumentRequirement[] {
    const requirementMap = new Map<string, DocumentRequirement>();
    const priorityMap = new Map<string, number>();

    // 按优先级从高到低排序，确保高优先级规则优先生效
    const sortedRules = [...matchedRules].sort((a, b) => b.priority - a.priority);

    for (const rule of sortedRules) {
      for (const req of rule.requirements) {
        const existingPriority = priorityMap.get(req.docType) || 0;
        // 只有更高优先级的规则才能覆盖已有要求
        if (!requirementMap.has(req.docType) || rule.priority > existingPriority) {
          requirementMap.set(req.docType, req);
          priorityMap.set(req.docType, rule.priority);
        }
      }
    }

    return Array.from(requirementMap.values());
  }

  /**
   * 比对推断要求与实际归档，标记缺失文书
   * @param patient 患者数据
   * @param requirements 推断的应备文书要求
   * @param actualDocuments 实际归档文书
   * @returns 检查结果
   */
  private checkCompleteness(
    patient: Patient,
    requirements: DocumentRequirement[],
    actualDocuments: ArchivedDocument[]
  ): CheckResult {
    // 构建实际归档的文书类型集合
    const foundDocTypes = new Set(actualDocuments.map(d => d.docType));

    // 找出缺失文书
    const missingDocuments: DocumentRequirement[] = [];

    for (const req of requirements) {
      if (foundDocTypes.has(req.docType)) {
        // 找到了主文书类型，不缺失
        continue;
      }

      // 检查是否有替代文书
      if (req.alternatives && req.alternatives.length > 0) {
        const hasAlternative = req.alternatives.some(alt => foundDocTypes.has(alt));
        if (hasAlternative) {
          // 有替代文书，不算缺失
          continue;
        }
      }

      // 确实缺失
      missingDocuments.push(req);
    }

    // 计算统计信息
    const inferredCount = requirements.length;
    const actualCount = actualDocuments.length;
    const missingCount = missingDocuments.length;
    const completionRate = inferredCount > 0
      ? (inferredCount - missingCount) / inferredCount
      : 1;

    // 构建手术列表字符串
    const surgeries = patient.surgeries?.map(s => s.surgeryName).filter(Boolean) || [];

    // 构建检查结果
    const result: CheckResult = {
      patientId: patient.patientId,
      patientName: patient.name,
      dept: patient.dept,
      inferredCount,
      actualCount,
      missingCount,
      completionRate,
      inferredRequirements: requirements,
      actualDocuments,
      missingDocuments,
      checkedAt: new Date().toISOString(),
      drgCode: patient.drg?.code,
      surgeries
    };

    return result;
  }
}

/**
 * 便捷函数：创建推断引擎并执行推断
 */
export async function inferArchiveCompleteness(
  patient: Patient,
  rules: MappingRule[],
  archiveIndex: ArchiveIndex
): Promise<CheckResult> {
  const engine = new InferenceEngine();
  return engine.infer(patient, rules, archiveIndex);
}

/**
 * 便捷函数：批量执行推断
 */
export async function inferBatchArchiveCompleteness(
  patients: Patient[],
  rules: MappingRule[],
  archiveIndex: ArchiveIndex
): Promise<CheckResult[]> {
  const engine = new InferenceEngine();
  return engine.inferBatch(patients, rules, archiveIndex);
}
