# 归档完整性逆向推断引擎

[![npm version](https://img.shields.io/npm/v/archivist-wizard.svg)](https://www.npmjs.com/package/archivist-wizard)
[![license](https://img.shields.io/npm/l/archivist-wizard.svg)](https://www.npmjs.com/package/archivist-wizard)
[![Node.js Version](https://img.shields.io/node/v/archivist-wizard.svg)](https://nodejs.org/)

## 项目简介

读取医保DRG分组、手术类型、关键医嘱等患者数据，自动逆向推断该患者住院期间应存在的病历文书清单，与实际归档文书比对后输出缺项预警报告，帮助病案室和医务科将归档核查从「事后人工检查」变为「事前自动预警」，显著降低返档率。

## 功能特性

- **DRG智能推断**：基于DRG分组代码（MDC分类）、手术类型、关键医嘱三类条件逆向推断应备病历文书，支持25+条默认规则覆盖20+临床场景
- **多数据源适配**：支持CSV/JSON格式读取患者数据和归档文书数据，支持目录批量处理
- **批量检查与科室洞察**：批量检查多个患者，按科室聚合统计缺失率，输出高风险科室预警（默认阈值30%）
- **可视化报告**：生成HTML可视化报告，包含完成率仪表盘、缺失文书类型排名柱状图、科室缺失率排名图
- **目录监听实时监控**：监听指定数据目录变化，新增或修改文件时自动触发增量检查，流式输出预警信息
- **灵活导出**：支持JSON/Text/HTML/CSV/Excel多种输出格式，方便接入现有工作流

## 技术栈

- Node.js / TypeScript (ES2022)
- CSV/JSON 数据处理
- ECharts 5.x 可视化图表
- Commander.js CLI框架

## 安装使用

### 环境要求

- Node.js >= 18.0.0

### 安装步骤

```bash
# 克隆项目
git clone <repository-url>
cd archivist-wizard

# 安装依赖
npm install

# 构建项目
npm run build
```

### 快速开始（5分钟上手）

**第一步：构建项目**

```bash
npm install
npm run build
```

**第二步：准备数据**

将患者数据和归档文书数据整理为 CSV 或 JSON 格式：

患者数据 CSV 示例（`data/sample-patients.csv`）：

```csv
patientId,drgCode,drgName,surgeryCode,surgeryName,admissionDate,dischargeDate
P001,C01A,心脏介入手术,36.06,心脏支架,2024-01-15,2024-01-22
P002,D01A,阑尾炎手术,47.01,阑尾切除术,2024-01-10,2024-01-15
```

归档文书 CSV 示例（`data/sample-archives.csv`）：

```csv
patientId,docId,docType,docName,createTime,creator
P001,D001,consent,支架知情同意书,2024-01-15 10:00,张三
P001,D002,procedure,支架操作记录,2024-01-15 11:00,李四
...
```

**第三步：运行检查**

```bash
# 单患者检查（输出到终端）
npm run cli check ./data/sample-patients.csv ./data/sample-archives.csv

# 批量检查并输出 JSON
npm run cli batch ./data/ ./data/ --format json --output result.json

# 生成 HTML 可视化报告
npm run cli report result.json --open
```

**第四步：解读报告**

- **完成率**：实际归档文书数 / 应备文书数
- **缺失清单**：列出缺失的文书类型及可接受的替代方案
- **科室预警**：缺失率 > 30% 的科室标记为高风险

## 命令参考

### check - 单患者检查

```bash
npm run cli check <patient-data> <archive-data> [options]
```

参数：
- `patient-data` - 患者数据文件路径（CSV或JSON）
- `archive-data` - 归档文书数据文件路径（CSV或JSON）

选项：
- `--mapping <file>` - 自定义规则映射表路径（默认使用 data/default-mapping.json）
- `-o, --output <file>` - 输出文件路径（不指定则输出到 stdout）
- `-f, --format <format>` - 输出格式，可选值：json / text（默认 text）

### batch - 批量检查

```bash
npm run cli batch <patient-dir> <archive-dir> [options]
```

参数：
- `patient-dir` - 患者数据目录路径（目录下所有 .csv 和 .json 文件）
- `archive-dir` - 归档数据目录路径（目录下所有 .csv 和 .json 文件）

选项：
- `--mapping <file>` - 自定义规则映射表路径（默认使用 data/default-mapping.json）
- `-o, --output <file>` - 输出文件路径（不指定则输出到 stdout）
- `-f, --format <format>` - 输出格式，可选值：json / text / csv（默认 text）
- `--by-dept` - 按科室聚合统计缺失率
- `--warning-threshold <rate>` - 高风险预警阈值，缺失率高于此值则预警（默认 0.3，即 30%）
- `--export-csv <file>` - 导出检查结果为 CSV 文件
- `--export-excel <file>` - 导出检查结果为 Excel 文件（含多工作表：患者详情、汇总、科室统计、高风险预警）

### report - 生成HTML报告

```bash
npm run cli report <result-json> [options]
```

参数：
- `result-json` - check/batch 命令输出的 JSON 文件路径

选项：
- `-t, --template <file>` - 自定义 HTML 模板路径（使用 EJS 语法，默认使用内置模板）
- `-o, --output <file>` - 输出文件路径（默认 output.html）
- `--open` - 生成报告后自动用浏览器打开

### watch - 目录监听（实时监控）

```bash
npm run cli watch <patient-dir> <archive-dir> [options]
```

参数：
- `patient-dir` - 患者数据目录路径
- `archive-dir` - 归档数据目录路径

选项：
- `--debounce <ms>` - 去抖动毫秒数，防止频繁触发（默认 2000ms）
- `--warning-threshold <rate>` - 高风险预警阈值（默认 0.3，即 30%）

按 `q` 键或 `Ctrl+C` 退出监听模式。

### import-mapping - 导入规则映射表

```bash
npm run cli import-mapping <mapping-file> [options]
```

参数：
- `mapping-file` - 自定义规则映射表 JSON 文件路径

选项：
- `-o, --output <file>` - 输出文件路径（不指定则输出到 stdout）
- `--merge` - 与默认规则合并（默认覆盖模式，不启用时自定义规则完全替换默认规则）

## Docker 部署

### 环境要求

- Docker >= 20.10.0
- Docker Compose >= 2.0.0（可选）

### 使用 Dockerfile 直接构建

```bash
# 构建镜像
docker build -t archivist-wizard:latest .

# 构建完成后运行 CLI
docker run --rm -v $(pwd)/data:/app/data archivist-wizard:latest check ./data/sample-patients.csv ./data/sample-archives.csv
```

### 使用 Docker Compose

**第一步：准备数据目录**

将患者数据文件和归档数据文件放入本地目录（如 `./data`），确保目录结构如下：

```
data/
├── sample-patients.csv    # 患者数据
├── sample-archives.csv    # 归档数据
└── default-mapping.json   # 规则映射表（可选，使用内置默认）
```

**第二步：启动容器**

```bash
# 构建并启动容器（显示帮助）
docker-compose up

# 单患者检查
docker-compose run --rm archivist-wizard check ./data/sample-patients.csv ./data/sample-archives.csv

# 批量检查
docker-compose run --rm archivist-wizard batch ./data/ ./data/

# 生成 HTML 报告
docker-compose run --rm -v $(pwd)/output:/app/output archivist-wizard report ./data/result.json --output ./output/report.html
```

**第三步：配置说明**

docker-compose.yml 中默认配置：

| 环境变量 | 默认值 | 说明 |
|---------|--------|------|
| `LOG_LEVEL` | info | 日志级别（DEBUG\|INFO\|WARN\|ERROR） |
| `DEFAULT_MAPPING_PATH` | data/default-mapping.json | 默认规则映射表路径 |
| `WATCH_DEBOUNCE_MS` | 2000 | 监听去抖动毫秒数 |

**挂载卷说明：**

- `./data:/app/data:ro` - 只读挂载患者数据目录（必选）
- `./output:/app/output` - 读写挂载输出目录（可选，用于保存报告）

### Docker 环境变量

| 变量名 | 说明 | 默认值 |
|--------|------|--------|
| `NODE_ENV` | 运行环境 | production |
| `LOG_LEVEL` | 日志级别 | info |
| `DEFAULT_MAPPING_PATH` | 规则映射表路径 | data/default-mapping.json |
| `ARCHIVE_DIR` | 归档数据目录 | ./data/archives |
| `WATCH_DEBOUNCE_MS` | 监听去抖动 | 2000 |

## Shell 自动补全

本项目提供 bash 和 zsh 自动补全脚本，支持命令名、参数和文件路径自动补全。

### Bash 补全（bash 5.x）

**安装方法：**

```bash
# 用户级安装（推荐）
mkdir -p ~/.bash_completion.d
cp scripts/completion.sh ~/.bash_completion_d/archivist-wizard
echo "source ~/.bash_completion_d/archivist-wizard" >> ~/.bashrc
source ~/.bashrc

# 或系统级安装（需要 root）
sudo cp scripts/completion.sh /usr/share/bash-completion/completions/archivist-wizard
```

**验证安装：**

```bash
source ~/.bashrc   # 或重新打开终端
archivist-wizard <TAB><TAB>   # 应显示 check batch report watch import-mapping
archivist-wizard check <TAB><TAB>   # 应显示文件路径和 --mapping --output --format 选项
```

### Zsh 补全（zsh 5.x）

**安装方法：**

```bash
# 用户级安装（推荐）
mkdir -p ~/.zsh/completion
cp scripts/completion.zsh ~/.zsh/completion/_archivist-wizard
echo "fpath=(~/.zsh/completion \$fpath)" >> ~/.zshrc
autoload -Uz compinit && compinit

# 或系统级安装（需要 root）
sudo cp scripts/completion.zsh /usr/share/zsh/site-functions/_archivist-wizard
```

**验证安装：**

```bash
exec zsh   # 或重新打开终端
archivist-wizard <TAB>   # 应显示命令列表
archivist-wizard check <TAB>   # 应显示文件路径和选项
```

### 支持的补全内容

| 命令 | 补全内容 |
|------|---------|
| `archivist-wizard` | 主命令列表（check, batch, report, watch, import-mapping） |
| `archivist-wizard check` | 患者数据文件（.csv/.json）、归档数据文件（.csv/.json） |
| `archivist-wizard batch` | 患者数据目录、归档数据目录 |
| `archivist-wizard report` | JSON 结果文件 |
| `archivist-wizard watch` | 患者数据目录、归档数据目录 |
| `archivist-wizard import-mapping` | JSON 规则映射文件 |

## 配置文件

创建 `.env` 文件（从 `.env.example` 复制）：

```env
LOG_LEVEL=info
DEFAULT_MAPPING_PATH=data/default-mapping.json
ARCHIVE_DIR=./data/archives
WATCH_DEBOUNCE_MS=2000
```

## 规则映射表编写指南

规则映射表是一个 JSON 数组，每个规则包含以下字段：

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `ruleId` | string | 是 | 规则唯一标识 |
| `name` | string | 是 | 规则名称（用于日志和报告） |
| `conditions` | object | 是 | 匹配条件 |
| `conditions.matchType` | string | 是 | 匹配类型：drgPrefix / surgeryCode / orderCode |
| `conditions.value` | string | 是 | 匹配的代码值 |
| `requirements` | array | 是 | 文书要求数组 |
| `requirements[].category` | string | 是 | 文书类别 |
| `requirements[].docType` | string | 是 | 文书类型 |
| `requirements[].docName` | string | 是 | 文书名称 |
| `requirements[].required` | boolean | 是 | 是否必填（固定为 true） |
| `requirements[].alternatives` | array | 否 | 可接受的替代文书类型 |
| `requirements[].remark` | string | 否 | 备注说明 |
| `priority` | number | 是 | 优先级（数字越大优先级越高，范围 1-20） |
| `enabled` | boolean | 否 | 是否启用（默认 true） |

**完整示例：**

```json
[
  {
    "ruleId": "R001",
    "name": "心脏支架手术文书要求",
    "conditions": {
      "matchType": "surgeryCode",
      "value": "36.06",
      "description": "心脏支架手术"
    },
    "requirements": [
      {
        "category": "知情同意类",
        "docType": "consent",
        "docName": "支架知情同意书",
        "required": true,
        "alternatives": ["支架知情同意书(替代)"]
      },
      {
        "category": "操作记录类",
        "docType": "procedure",
        "docName": "支架操作记录",
        "required": true
      },
      {
        "category": "医嘱单类",
        "docType": "order",
        "docName": "术后医嘱单",
        "required": true
      },
      {
        "category": "病程记录类",
        "docType": "progress",
        "docName": "术后病程记录",
        "required": true
      }
    ],
    "priority": 15,
    "enabled": true
  },
  {
    "ruleId": "R002",
    "name": "化疗医嘱文书要求",
    "conditions": {
      "matchType": "orderCode",
      "value": "CHEMO",
      "description": "化疗医嘱"
    },
    "requirements": [
      {
        "category": "知情同意类",
        "docType": "consent",
        "docName": "化疗知情同意书",
        "required": true
      },
      {
        "category": "治疗方案类",
        "docType": "plan",
        "docName": "化疗方案",
        "required": true
      },
      {
        "category": "病程记录类",
        "docType": "progress",
        "docName": "不良反应记录",
        "required": true,
        "remark": "记录化疗后不良反应"
      }
    ],
    "priority": 18,
    "enabled": true
  }
]
```

## 常见问题

**Q: 如何添加自定义规则？**
A: 使用 `import-mapping` 命令导入自定义规则映射表：
```bash
npm run cli import-mapping ./my-custom-mapping.json --merge --output merged-mapping.json
```
启用 `--merge` 时，自定义规则与默认规则合并；不启用时完全替换默认规则。

**Q: 支持哪些数据格式？**
A: 支持 CSV 和 JSON 两种格式。CSV 文件需包含指定列名（patientId, drgCode, surgeryCode 等）；JSON 文件需符合 Patient 数据结构（见 src/types.ts）。

**Q: 如何解读缺失率？**
A: 缺失率 = 缺失文书数 / 应备文书数。缺失率 > 30% 的科室会触发高风险预警，可在 batch 命令中使用 `--warning-threshold` 参数调整阈值。

**Q: 如何调整高风险预警阈值？**
A: batch 命令和 watch 命令都支持 `--warning-threshold` 参数：
```bash
npm run cli batch ./data/ ./data/ --warning-threshold 0.5   # 设置阈值为 50%
npm run cli watch ./data/ ./data/ --warning-threshold 0.2  # 设置阈值为 20%
```

**Q: 规则映射表中的 alternatives 字段有什么用？**
A: alternatives 定义可接受的替代文书类型。例如：支架知情同意的 alternatives 可以是"支架知情同意(替代)"，当主文书缺失但替代文书存在时，不算作缺失。

**Q: 批量检查支持按科室维度统计吗？**
A: 支持。使用 `--by-dept` 参数启用科室维度聚合：
```bash
npm run cli batch ./data/ ./data/ --by-dept --format json
```
输出结果包含 `deptStats` 字段，显示各科室的完成率、缺失数和缺失率排名。

**Q: 如何将检查结果导出为 Excel？**
A: 使用 batch 命令的 `--export-excel` 参数：
```bash
npm run cli batch ./data/ ./data/ --export-excel ./output.xlsx
```
Excel 文件包含多个工作表：患者详情、汇总信息、科室统计（若启用 --by-dept）、高风险预警（若有）。

## License

MIT License

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
