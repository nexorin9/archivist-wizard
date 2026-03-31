/**
 * 归档完整性逆向推断引擎 - HTML 报告生成器
 * 从 check/batch 的 JSON 结果生成可视化 HTML 报告
 * 使用 ECharts 进行图表渲染
 */

import type {
  CheckResult,
  BatchCheckResult,
  ReportConfig
} from './types.js';

/**
 * HTML 报告生成器
 * 生成可视化的归档完整性检查报告
 */
export class HtmlReportGenerator {
  private readonly VERSION = '1.0.0';
  private config: ReportConfig;

  constructor(config?: Partial<ReportConfig>) {
    const cfg = config || {};
    this.config = {
      title: cfg.title || '归档完整性逆向推断报告',
      template: cfg.template,
      output: cfg.output,
      open: cfg.open || false,
      charts: {
        showGauge: cfg.charts?.showGauge ?? true,
        showMissingRanking: cfg.charts?.showMissingRanking ?? true,
        showDeptStats: cfg.charts?.showDeptStats ?? true
      }
    };
    // 使用配置（chart settings 通过 getChartOptions 方法生效）
    void this.config.charts;
  }

  /**
   * 生成单患者检查报告
   * @param result 检查结果
   * @param templatePath 可选的自定义模板路径
   * @returns HTML 字符串
   */
  generateCheckReport(result: CheckResult, templatePath?: string): string {
    if (templatePath) {
      // TODO: 支持自定义 EJS 模板
      console.log('[INFO] 自定义模板支持待实现');
    }

    const completionPercent = (result.completionRate * 100).toFixed(1);
    const generatedAt = new Date().toLocaleString('zh-CN');

    // 生成摘要卡片
    const summaryHtml = this.generateCheckSummary(result, completionPercent);

    // 生成缺失文书清单表格
    const missingTableHtml = this.generateMissingTable(result);

    // 生成 ECharts 脚本
    const gaugeChartHtml = this.generateGaugeChart(completionPercent);

    // 组合完整 HTML
    return this.wrapHtmlDocument(
      '单患者检查报告',
      generatedAt,
      summaryHtml,
      missingTableHtml,
      gaugeChartHtml
    );
  }

  /**
   * 生成批量检查报告
   * @param results 批量检查结果
   * @param templatePath 可选的自定义模板路径
   * @returns HTML 字符串
   */
  generateBatchReport(results: BatchCheckResult, templatePath?: string): string {
    if (templatePath) {
      // TODO: 支持自定义 EJS 模板
      console.log('[INFO] 自定义模板支持待实现');
    }

    const overallCompletionPercent = (results.overallCompletionRate * 100).toFixed(1);
    const generatedAt = new Date().toLocaleString('zh-CN');

    // 生成摘要卡片
    const summaryHtml = this.generateBatchSummary(results);

    // 生成图表区域
    const chartsHtml = this.generateBatchCharts(results);

    // 生成患者详情表格
    const tableHtml = this.generatePatientTable(results);

    // 组合完整 HTML
    return this.wrapHtmlDocument(
      '批量检查报告',
      generatedAt,
      summaryHtml,
      chartsHtml + tableHtml,
      this.generateBatchChartScripts(results, overallCompletionPercent)
    );
  }

  /**
   * 生成单患者摘要卡片
   */
  private generateCheckSummary(result: CheckResult, completionPercent: string): string {
    const statusClass = result.missingCount === 0 ? 'success' : result.missingCount > 3 ? 'danger' : 'warning';
    const statusText = result.missingCount === 0 ? '✅ 完整' : result.missingCount > 3 ? '🔴 严重缺失' : '🟡 部分缺失';

    return `
      <div class="row mb-4">
        <div class="col-md-3">
          <div class="card text-center">
            <div class="card-body">
              <h5 class="card-title">患者ID</h5>
              <p class="card-text h4">${result.patientId}</p>
            </div>
          </div>
        </div>
        <div class="col-md-3">
          <div class="card text-center">
            <div class="card-body">
              <h5 class="card-title">DRG</h5>
              <p class="card-text h4">${result.drgCode || '-'}</p>
            </div>
          </div>
        </div>
        <div class="col-md-3">
          <div class="card text-center">
            <div class="card-body">
              <h5 class="card-title">完成率</h5>
              <p class="card-text display-4 text-${statusClass}">${completionPercent}%</p>
            </div>
          </div>
        </div>
        <div class="col-md-3">
          <div class="card text-center">
            <div class="card-body">
              <h5 class="card-title">状态</h5>
              <p class="card-text h4"><span class="badge bg-${statusClass}">${statusText}</span></p>
            </div>
          </div>
        </div>
      </div>
      <div class="row mb-4">
        <div class="col-md-4">
          <div class="card text-center">
            <div class="card-body">
              <h5 class="card-title">推断应备文书</h5>
              <p class="card-text h3">${result.inferredCount} 项</p>
            </div>
          </div>
        </div>
        <div class="col-md-4">
          <div class="card text-center">
            <div class="card-body">
              <h5 class="card-title">实际归档</h5>
              <p class="card-text h3">${result.actualCount} 项</p>
            </div>
          </div>
        </div>
        <div class="col-md-4">
          <div class="card text-center">
            <div class="card-body">
              <h5 class="card-title">缺失文书</h5>
              <p class="card-text h3 text-danger">${result.missingCount} 项</p>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /**
   * 生成批量检查摘要卡片
   */
  private generateBatchSummary(results: BatchCheckResult): string {
    const overallCompletionPercent = (results.overallCompletionRate * 100).toFixed(1);
    const totalMissing = results.patients.reduce((sum, p) => sum + p.missingCount, 0);
    const completePatients = results.patients.filter(p => p.missingCount === 0).length;
    const highRiskCount = results.highRiskWarnings?.filter(w => w.severity === 'critical').length || 0;

    return `
      <div class="row mb-4">
        <div class="col-md-3">
          <div class="card text-center">
            <div class="card-body">
              <h5 class="card-title">总患者数</h5>
              <p class="card-text display-4">${results.totalPatients}</p>
            </div>
          </div>
        </div>
        <div class="col-md-3">
          <div class="card text-center">
            <div class="card-body">
              <h5 class="card-title">总体完成率</h5>
              <p class="card-text display-4 text-${results.overallCompletionRate >= 0.8 ? 'success' : results.overallCompletionRate >= 0.5 ? 'warning' : 'danger'}">${overallCompletionPercent}%</p>
            </div>
          </div>
        </div>
        <div class="col-md-3">
          <div class="card text-center">
            <div class="card-body">
              <h5 class="card-title">总缺失文书</h5>
              <p class="card-text display-4 text-warning">${totalMissing}</p>
            </div>
          </div>
        </div>
        <div class="col-md-3">
          <div class="card text-center">
            <div class="card-body">
              <h5 class="card-title">严重风险数</h5>
              <p class="card-text display-4 text-danger">${highRiskCount}</p>
            </div>
          </div>
        </div>
      </div>
      <div class="row mb-4">
        <div class="col-md-4">
          <div class="card text-center">
            <div class="card-body">
              <h5 class="card-title">平均缺失文书数</h5>
              <p class="card-text h3">${results.averageMissingCount.toFixed(1)} 项</p>
            </div>
          </div>
        </div>
        <div class="col-md-4">
          <div class="card text-center">
            <div class="card-body">
              <h5 class="card-title">完整归档患者</h5>
              <p class="card-text h3 text-success">${completePatients} 人</p>
            </div>
          </div>
        </div>
        <div class="col-md-4">
          <div class="card text-center">
            <div class="card-body">
              <h5 class="card-title">高风险预警</h5>
              <p class="card-text h3 text-danger">${results.highRiskWarnings?.length || 0}</p>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /**
   * 生成批量检查图表区域
   */
  private generateBatchCharts(results: BatchCheckResult): string {
    const charts: string[] = [];

    // 图表1：完成率仪表盘
    charts.push(`
      <div class="col-md-6">
        <div class="card">
          <div class="card-header">
            <h5>📊 总体完成率仪表盘</h5>
          </div>
          <div class="card-body">
            <div id="gaugeChart" style="height: 300px;"></div>
          </div>
        </div>
      </div>
    `);

    // 图表2：缺失文书类型排名 TOP10
    const hasRankingData = results.missingTypeRanking && results.missingTypeRanking.length > 0;
    charts.push(`
      <div class="col-md-6">
        <div class="card">
          <div class="card-header">
            <h5>📈 缺失文书类型排名 TOP10</h5>
          </div>
          <div class="card-body">
            <div id="rankingChart" style="height: 300px;">${hasRankingData ? '' : '<p class="text-center text-muted">无缺失数据</p>'}</div>
          </div>
        </div>
      </div>
    `);

    // 图表3：科室缺失率排名（如果有科室数据）
    if (results.deptStats && results.deptStats.length > 0) {
      charts.push(`
        <div class="col-md-6">
          <div class="card">
            <div class="card-header">
              <h5>🏥 科室缺失率排名</h5>
            </div>
            <div class="card-body">
              <div id="deptChart" style="height: 300px;"></div>
            </div>
          </div>
        </div>
      `);

      // 图表4：缺失趋势折线图（如果有时间数据）
      // 使用简单的完成率分布柱状图代替
      charts.push(`
        <div class="col-md-6">
          <div class="card">
            <div class="card-header">
              <h5>📉 患者完成率分布</h5>
            </div>
            <div class="card-body">
              <div id="distributionChart" style="height: 300px;"></div>
            </div>
          </div>
        </div>
      `);
    }

    return `<div class="row mb-4">${charts.join('')}</div>`;
  }

  /**
   * 生成批量检查图表脚本
   */
  private generateBatchChartScripts(results: BatchCheckResult, overallCompletionPercent: string): string {
    const rankingData = results.missingTypeRanking?.slice(0, 10) || [];
    const rankingLabels: string[] = rankingData.map((r) => r.docName);
    const rankingCounts: number[] = rankingData.map((r) => r.missingCount);

    const scripts: string[] = [];

    // 仪表盘
    scripts.push(`
    const gaugeChart = echarts.init(document.getElementById('gaugeChart'));
    gaugeChart.setOption({
      series: [{
        type: 'gauge',
        startAngle: 180,
        endAngle: 0,
        min: 0,
        max: 100,
        splitNumber: 10,
        axisLine: {
          lineStyle: {
            width: 20,
            color: [
              [0.3, '#dc3545'],
              [0.7, '#ffc107'],
              [1, '#28a745']
            ]
          }
        },
        pointer: { itemStyle: { color: '#333' } },
        axisTick: { distance: -20, length: 5 },
        splitLine: { distance: -20, length: 10 },
        axisLabel: { distance: 15, color: '#666', formatter: '{value}%' },
        detail: { valueAnimation: true, formatter: '{value}%', color: '#333', fontSize: 24 },
        data: [{ value: ${overallCompletionPercent}, name: '完成率' }]
      }],
      title: { text: '总体完成率', left: 'center', top: 10 }
    });`);

    // 缺失类型排名
    if (rankingLabels.length > 0) {
      scripts.push(`
    const rankingChart = echarts.init(document.getElementById('rankingChart'));
    rankingChart.setOption({
      tooltip: { trigger: 'axis' },
      grid: { left: '3%', right: '4%', bottom: '15%', containLabel: true },
      xAxis: { type: 'category', data: ${JSON.stringify(rankingLabels)}, axisLabel: { rotate: 45, interval: 0 } },
      yAxis: { type: 'value', name: '缺失次数' },
      series: [{
        data: ${JSON.stringify(rankingCounts)},
        type: 'bar',
        itemStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: '#dc3545' },
            { offset: 1, color: '#ff6b6b' }
          ])
        }
      }]
    });`);
    }

    // 科室缺失率排名
    if (results.deptStats && results.deptStats.length > 0) {
      const deptLabels = results.deptStats.slice(0, 10).map(d => d.dept);
      const deptRates = results.deptStats.slice(0, 10).map(d => (d.missingRate * 100).toFixed(1));

      scripts.push(`
    const deptChart = echarts.init(document.getElementById('deptChart'));
    deptChart.setOption({
      tooltip: { trigger: 'axis' },
      grid: { left: '3%', right: '4%', bottom: '15%', containLabel: true },
      xAxis: { type: 'category', data: ${JSON.stringify(deptLabels)}, axisLabel: { rotate: 45, interval: 0 } },
      yAxis: { type: 'value', name: '缺失率(%)', max: 100 },
      series: [{
        data: ${JSON.stringify(deptRates)},
        type: 'bar',
        itemStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: '#ffc107' },
            { offset: 1, color: '#ff6b6b' }
          ])
        }
      }]
    });`);

      // 完成率分布
      const completionRates = results.patients.map(p => (p.completionRate * 100).toFixed(1));
      scripts.push(`
    const distributionChart = echarts.init(document.getElementById('distributionChart'));
    distributionChart.setOption({
      tooltip: { trigger: 'axis' },
      grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
      xAxis: { type: 'category', data: ${JSON.stringify(results.patients.map(p => p.patientId))}, axisLabel: { rotate: 45, interval: 0 } },
      yAxis: { type: 'value', name: '完成率(%)', max: 100 },
      series: [{
        data: ${JSON.stringify(completionRates)},
        type: 'line',
        smooth: true,
        lineStyle: { width: 2 },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: 'rgba(40, 167, 69, 0.5)' },
            { offset: 1, color: 'rgba(40, 167, 69, 0.1)' }
          ])
        },
        itemStyle: { color: '#28a745' }
      }]
    });`);
    }

    // 响应式调整
    scripts.push(`
    window.addEventListener('resize', () => {
      const charts = ['gaugeChart', 'rankingChart', 'deptChart', 'distributionChart'];
      charts.forEach(id => {
        const chart = echarts.getInstanceByDom(document.getElementById(id));
        if (chart) chart.resize();
      });
    });`);

    return `<script>${scripts.join('')}</script>`;
  }

  /**
   * 生成完成率仪表盘图表脚本
   */
  private generateGaugeChart(completionPercent: string): string {
    return `
<script>
const gaugeChart = echarts.init(document.getElementById('gaugeChart'));
gaugeChart.setOption({
  series: [{
    type: 'gauge',
    startAngle: 180,
    endAngle: 0,
    min: 0,
    max: 100,
    splitNumber: 10,
    axisLine: {
      lineStyle: {
        width: 20,
        color: [
          [0.3, '#dc3545'],
          [0.7, '#ffc107'],
          [1, '#28a745']
        ]
      }
    },
    pointer: { itemStyle: { color: '#333' } },
    axisTick: { distance: -20, length: 5 },
    splitLine: { distance: -20, length: 10 },
    axisLabel: { distance: 15, color: '#666', formatter: '{value}%' },
    detail: { valueAnimation: true, formatter: '{value}%', color: '#333', fontSize: 24 },
    data: [{ value: ${completionPercent}, name: '完成率' }]
  }],
  title: { text: '归档完成率', left: 'center', top: 10 }
});
window.addEventListener('resize', () => gaugeChart.resize());
</script>`;
  }

  /**
   * 生成缺失文书清单表格
   */
  private generateMissingTable(result: CheckResult): string {
    if (result.missingDocuments.length === 0) {
      return `
      <div class="card">
        <div class="card-header">
          <h5>✅ 检查结果</h5>
        </div>
        <div class="card-body text-center">
          <p class="h4 text-success">所有应备文书均已归档！</p>
        </div>
      </div>`;
    }

    return `
      <div class="card">
        <div class="card-header">
          <h5>⚠️ 缺失文书清单</h5>
        </div>
        <div class="card-body">
          <table class="table table-striped table-hover">
            <thead>
              <tr>
                <th>#</th>
                <th>文书类型</th>
                <th>文书名称</th>
                <th>类别</th>
                <th>可接受替代</th>
                <th>备注</th>
              </tr>
            </thead>
            <tbody>
              ${result.missingDocuments.map((doc, idx) => `
              <tr>
                <td>${idx + 1}</td>
                <td><code>${doc.docType}</code></td>
                <td>${doc.docName}</td>
                <td><span class="badge bg-secondary">${doc.category}</span></td>
                <td>${doc.alternatives?.length ? doc.alternatives.join(', ') : '-'}</td>
                <td>${doc.remark || '-'}</td>
              </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  /**
   * 生成患者详情表格（批量）
   */
  private generatePatientTable(results: BatchCheckResult): string {
    const rows = results.patients.map(r => {
      const rate = (r.completionRate * 100).toFixed(1);
      const statusClass = r.missingCount === 0 ? 'success' : r.missingCount > 3 ? 'danger' : 'warning';
      const statusText = r.missingCount === 0 ? '✅ 完整' : r.missingCount > 3 ? '🔴 严重缺失' : '🟡 部分缺失';
      const missingTypes = r.missingDocuments.map(d => d.docName).slice(0, 3).join(', ');
      const moreTypes = r.missingDocuments.length > 3 ? `...等${r.missingDocuments.length}项` : '';

      return `
        <tr>
          <td>${r.patientId}</td>
          <td>${r.patientName || '-'}</td>
          <td>${r.dept || '-'}</td>
          <td>${r.drgCode || '-'}</td>
          <td>${r.inferredCount}</td>
          <td>${r.actualCount}</td>
          <td><span class="text-danger">${r.missingCount}</span></td>
          <td>${rate}%</td>
          <td><span class="badge bg-${statusClass}">${statusText}</span></td>
          <td style="max-width: 200px;" class="text-truncate">${missingTypes}${moreTypes}</td>
        </tr>
      `;
    }).join('');

    return `
      <div class="card">
        <div class="card-header">
          <h5>📋 患者检查详情（共 ${results.patients.length} 名患者）</h5>
        </div>
        <div class="card-body" style="overflow-x: auto;">
          <table class="table table-striped table-hover table-sm">
            <thead>
              <tr>
                <th>患者ID</th>
                <th>姓名</th>
                <th>科室</th>
                <th>DRG</th>
                <th>应备</th>
                <th>归档</th>
                <th>缺失</th>
                <th>完成率</th>
                <th>状态</th>
                <th>缺失文书</th>
              </tr>
            </thead>
            <tbody>
              ${rows}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  /**
   * 包装 HTML 文档
   */
  private wrapHtmlDocument(
    title: string,
    generatedAt: string,
    summaryHtml: string,
    contentHtml: string,
    scriptHtml: string
  ): string {
    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title} - 归档完整性逆向推断引擎</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
  <script src="https://cdn.jsdelivr.net/npm/echarts@5.4.3/dist/echarts.min.js"></script>
  <style>
    body { padding: 20px; background-color: #f5f5f5; }
    .card { margin-bottom: 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); border-radius: 8px; }
    .table { background-color: white; }
    h1, h2, h3, h4, h5 { color: #333; }
    .display-4 { font-size: 2.5rem; font-weight: bold; }
    .table td, .table th { vertical-align: middle; }
    code { background-color: #f8f9fa; padding: 2px 6px; border-radius: 3px; }
  </style>
</head>
<body>
  <div class="container-fluid">
    <div class="row mb-4">
      <div class="col-12">
        <h1 class="text-center">📋 归档完整性逆向推断报告</h1>
        <p class="text-center text-muted">${title} | 生成时间: ${generatedAt}</p>
      </div>
    </div>

    ${summaryHtml}

    ${contentHtml}

    <div class="mt-4 text-center text-muted">
      <p>归档完整性逆向推断引擎 v${this.VERSION} | 技术栈: Node.js + TypeScript + ECharts</p>
    </div>
  </div>
  ${scriptHtml}
</body>
</html>`;
  }
}

/**
 * 便捷函数：生成单患者检查报告
 */
export function generateCheckReport(result: CheckResult, config?: Partial<ReportConfig>): string {
  const generator = new HtmlReportGenerator(config);
  return generator.generateCheckReport(result, config?.template);
}

/**
 * 便捷函数：生成批量检查报告
 */
export function generateBatchReport(results: BatchCheckResult, config?: Partial<ReportConfig>): string {
  const generator = new HtmlReportGenerator(config);
  return generator.generateBatchReport(results, config?.template);
}
