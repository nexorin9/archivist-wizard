/**
 * 规则映射表读取和合并模块
 * 负责加载默认规则、自定义规则，并进行规则匹配
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  MappingRule,
  MatchCondition,
  DocumentRequirement,
  Patient,
  MappingLoaderConfig
} from './types.js';
import { log } from './logger.js';

/**
 * 规则映射表加载器
 * 提供默认规则加载、自定义规则加载、规则合并和匹配功能
 */
export class RuleMappingLoader {
  private rules: MappingRule[] = [];
  private defaultMappingPath: string;
  private config: MappingLoaderConfig;

  constructor(config: MappingLoaderConfig = {}) {
    this.config = {
      defaultMappingPath: config.defaultMappingPath || 'data/default-mapping.json',
      validateRules: config.validateRules !== false,
      ...config
    };
    // 解析为相对于项目根目录的路径
    this.defaultMappingPath = this.resolvePath(this.config.defaultMappingPath || 'data/default-mapping.json');
  }

  /**
   * 解析路径为绝对路径
   */
  private resolvePath(relativePath: string): string {
    if (path.isAbsolute(relativePath)) {
      return relativePath;
    }
    // 相对于项目根目录（CLI 运行时的工作目录）
    const projectRoot = process.cwd();
    return path.resolve(projectRoot, relativePath);
  }

  /**
   * 加载默认规则映射表
   * 从 data/default-mapping.json 读取默认规则
   */
  loadDefaultMapping(): MappingRule[] {
    try {
      if (!fs.existsSync(this.defaultMappingPath)) {
        log.warn(`默认规则映射表不存在: ${this.defaultMappingPath}`);
        return [];
      }

      const content = fs.readFileSync(this.defaultMappingPath, 'utf-8');
      const data = JSON.parse(content);

      if (!data.rules || !Array.isArray(data.rules)) {
        throw new Error('默认规则映射表格式错误：缺少 rules 数组');
      }

      const defaultRules = data.rules as MappingRule[];

      if (this.config.validateRules) {
        const validationErrors = this.validateRules(defaultRules);
        if (validationErrors.length > 0) {
          log.warn(`默认规则映射表验证发现问题:\n  ${validationErrors.join('\n  ')}`);
        }
      }

      // 只保留启用的规则
      this.rules = defaultRules.filter(rule => rule.enabled !== false);
      log.info(`已加载 ${this.rules.length} 条默认规则`);
      return this.rules;
    } catch (error) {
      log.error(`加载默认规则映射表失败: ${(error as Error).message}`);
      return [];
    }
  }

  /**
   * 加载自定义规则映射表
   * @param customPath 自定义规则文件路径
   */
  loadCustomMapping(customPath: string): MappingRule[] {
    try {
      const resolvedPath = this.resolvePath(customPath);

      if (!fs.existsSync(resolvedPath)) {
        throw new Error(`自定义规则映射表不存在: ${resolvedPath}`);
      }

      const content = fs.readFileSync(resolvedPath, 'utf-8');
      const data = JSON.parse(content);

      if (!data.rules || !Array.isArray(data.rules)) {
        throw new Error('自定义规则映射表格式错误：缺少 rules 数组');
      }

      const customRules = data.rules as MappingRule[];

      // 验证自定义规则
      const validationErrors = this.validateRules(customRules);
      if (validationErrors.length > 0) {
        throw new Error(`自定义规则映射表验证失败:\n  ${validationErrors.join('\n  ')}`);
      }

      // 合并规则
      this.rules = this.mergeRules(this.rules, customRules);
      log.info(`已合并自定义规则，当前共 ${this.rules.length} 条规则`);
      return this.rules;
    } catch (error) {
      log.error(`加载自定义规则映射表失败: ${(error as Error).message}`);
      throw error;
    }
  }

  /**
   * 合并规则
   * 自定义规则覆盖默认规则（按 ruleId 匹配）
   * @param defaultRules 默认规则
   * @param customRules 自定义规则
   */
  mergeRules(defaultRules: MappingRule[], customRules: MappingRule[]): MappingRule[] {
    // 创建默认规则映射
    const ruleMap = new Map<string, MappingRule>();
    for (const rule of defaultRules) {
      ruleMap.set(rule.ruleId, rule);
    }

    // 覆盖或添加自定义规则
    for (const customRule of customRules) {
      if (customRule.enabled !== false) {
        ruleMap.set(customRule.ruleId, customRule);
      } else {
        // 如果自定义规则明确禁用，则移除默认规则
        ruleMap.delete(customRule.ruleId);
      }
    }

    // 按优先级排序（从高到低）
    const mergedRules = Array.from(ruleMap.values());
    mergedRules.sort((a, b) => b.priority - a.priority);

    return mergedRules;
  }

  /**
   * 验证规则格式合法性
   * @param rules 要验证的规则数组
   * @returns 验证错误信息数组（空数组表示验证通过）
   */
  validateRules(rules: MappingRule[]): string[] {
    const errors: string[] = [];

    for (let i = 0; i < rules.length; i++) {
      const rule = rules[i];

      // 检查必填字段
      if (!rule.ruleId) {
        errors.push(`规则[${i}]: 缺少 ruleId`);
      }
      if (!rule.name) {
        errors.push(`规则[${i}] "${rule.ruleId}": 缺少 name`);
      }

      // 检查 conditions
      if (!rule.conditions || !Array.isArray(rule.conditions) || rule.conditions.length === 0) {
        errors.push(`规则[${i}] "${rule.ruleId}": conditions 必须为非空数组`);
      } else {
        for (let j = 0; j < rule.conditions.length; j++) {
          const condition = rule.conditions[j];
          if (!condition.matchType) {
            errors.push(`规则[${i}] "${rule.ruleId}" conditions[${j}]: 缺少 matchType`);
          } else if (!['drgPrefix', 'surgeryCode', 'orderCode'].includes(condition.matchType)) {
            errors.push(`规则[${i}] "${rule.ruleId}" conditions[${j}]: matchType 无效 (${condition.matchType})`);
          }
          if (!condition.value) {
            errors.push(`规则[${i}] "${rule.ruleId}" conditions[${j}]: 缺少 value`);
          }
        }
      }

      // 检查 requirements
      if (!rule.requirements || !Array.isArray(rule.requirements) || rule.requirements.length === 0) {
        errors.push(`规则[${i}] "${rule.ruleId}": requirements 必须为非空数组`);
      } else {
        for (let j = 0; j < rule.requirements.length; j++) {
          const req = rule.requirements[j];
          if (req.required !== true) {
            errors.push(`规则[${i}] "${rule.ruleId}" requirements[${j}]: required 必须为 true`);
          }
          if (!req.docType) {
            errors.push(`规则[${i}] "${rule.ruleId}" requirements[${j}]: 缺少 docType`);
          }
          if (!req.docName) {
            errors.push(`规则[${i}] "${rule.ruleId}" requirements[${j}]: 缺少 docName`);
          }
        }
      }

      // 检查 priority
      if (typeof rule.priority !== 'number') {
        errors.push(`规则[${i}] "${rule.ruleId}": priority 必须为数字`);
      }
    }

    return errors;
  }

  /**
   * 获取患者匹配的规则
   * @param patient 患者数据
   * @returns 匹配到的规则数组
   */
  matchRules(patient: Patient): MappingRule[] {
    const matchedRules: MappingRule[] = [];

    for (const rule of this.rules) {
      if (this.doesRuleMatchPatient(rule, patient)) {
        matchedRules.push(rule);
      }
    }

    return matchedRules;
  }

  /**
   * 检查单条规则是否匹配患者
   * 规则：同一 matchType 下的多个条件为 OR 关系，不同 matchType 之间为 AND 关系
   * 例如：DRG前缀=C01 AND (手术代码=36.06 OR 手术代码=36.07)
   */
  private doesRuleMatchPatient(rule: MappingRule, patient: Patient): boolean {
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
  private doesSingleConditionMatch(condition: MatchCondition, patient: Patient, matchType: string): boolean {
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
    return patient.drg.code.startsWith(prefix) || patient.drg.code.toUpperCase() === prefix.toUpperCase();
  }

  /**
   * 手术代码精确匹配
   */
  private matchSurgeryCode(code: string, patient: Patient): boolean {
    if (!patient.surgeries || patient.surgeries.length === 0) {
      return false;
    }
    return patient.surgeries.some(surgery =>
      surgery.surgeryCode === code || surgery.surgeryCode.startsWith(code + '.')
    );
  }

  /**
   * 医嘱代码模糊匹配
   * 匹配包含该代码的所有医嘱
   */
  private matchOrderCode(orderCode: string, patient: Patient): boolean {
    if (!patient.criticalOrders || patient.criticalOrders.length === 0) {
      return false;
    }
    const normalizedOrderCode = orderCode.toUpperCase();
    return patient.criticalOrders.some(order =>
      order.toUpperCase().includes(normalizedOrderCode) ||
      normalizedOrderCode.includes(order.toUpperCase())
    );
  }

  /**
   * 根据患者数据获取应备文书要求
   * @param patient 患者数据
   * @returns 文书要求数组
   */
  getRequirements(patient: Patient): DocumentRequirement[] {
    const matchedRules = this.matchRules(patient);

    if (matchedRules.length === 0) {
      log.debug(`患者 ${patient.patientId} 未匹配到任何规则`);
      return [];
    }

    const requirements = this.collectRequirements(matchedRules);
    log.debug(`患者 ${patient.patientId} 匹配到 ${matchedRules.length} 条规则，推断出 ${requirements.length} 项文书要求`);
    return requirements;
  }

  /**
   * 收集所有匹配规则的文书要求，去重
   */
  private collectRequirements(matchedRules: MappingRule[]): DocumentRequirement[] {
    const requirementMap = new Map<string, DocumentRequirement>();

    // 按优先级从高到低处理
    for (const rule of matchedRules) {
      for (const req of rule.requirements) {
        // 使用 docType 作为唯一标识，高优先级规则覆盖低优先级
        const existing = requirementMap.get(req.docType);
        if (!existing || rule.priority > this.getRulePriority(existing)) {
          // 需要通过额外信息追踪来源规则，暂时用简单的优先级判断
          requirementMap.set(req.docType, req);
        }
      }
    }

    return Array.from(requirementMap.values());
  }

  /**
   * 获取文书要求对应的规则优先级（简化实现）
   */
  private getRulePriority(_req: DocumentRequirement): number {
    // 简化：默认返回中等优先级
    // 实际实现需要追踪每个 req 的来源规则
    return 10;
  }

  /**
   * 获取当前所有规则
   */
  getRules(): MappingRule[] {
    return this.rules;
  }

  /**
   * 加载并合并规则（便捷方法）
   * @param customPath 可选的自定义规则路径
   */
  load(customPath?: string): MappingRule[] {
    this.loadDefaultMapping();
    if (customPath) {
      this.loadCustomMapping(customPath);
    }
    return this.rules;
  }
}

/**
 * 便捷函数：创建规则加载器并加载规则
 */
export async function loadMapping(config: MappingLoaderConfig = {}): Promise<RuleMappingLoader> {
  const loader = new RuleMappingLoader(config);
  await Promise.resolve(); // 确保异步一致性
  loader.load(config.customMappingPath);
  return loader;
}
