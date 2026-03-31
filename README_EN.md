# Archive Completeness Reverse Inference Engine

[![npm version](https://img.shields.io/npm/v/archivist-wizard.svg)](https://www.npmjs.com/package/archivist-wizard)
[![license](https://img.shields.io/npm/l/archivist-wizard.svg)](https://www.npmjs.com/package/archivist-wizard)
[![Node.js Version](https://img.shields.io/node/v/archivist-wizard.svg)](https://nodejs.org/)

## Project Overview

Reads patient data including medical insurance DRG grouping, surgery types, and key orders, automatically reverse-inferring the list of medical documents that should exist for the patient's hospital stay. Compares against actual archived documents and outputs missing item warning reports, helping medical record rooms and clinical departments transform archive verification from "post-hoc manual inspection" to "proactive automatic early warning," significantly reducing the rate of re-filing.

## Features

- **DRG Intelligent Inference**: Reverse-infers required medical documents based on three conditions: DRG grouping codes (MDC classification), surgery types, and key orders. Supports 25+ default rules covering 20+ clinical scenarios
- **Multi-Source Data Adaptation**: Supports CSV/JSON format for reading patient data and archived document data, with directory batch processing
- **Batch Check & Department Insights**: Batch checks multiple patients, aggregates missing rate statistics by department, and outputs high-risk department warnings (default threshold 30%)
- **Visual Reports**: Generates HTML visual reports with completion rate dashboard, missing document type ranking charts, and department missing rate ranking charts
- **Directory Watch Real-Time Monitoring**: Monitors specified data directory changes, automatically triggers incremental checks when files are added or modified, and streams warning information
- **Flexible Export**: Supports multiple output formats including JSON/Text/HTML/CSV/Excel for easy integration into existing workflows

## Tech Stack

- Node.js / TypeScript (ES2022)
- CSV/JSON Data Processing
- ECharts 5.x Visualization
- Commander.js CLI Framework

## Installation

### Requirements

- Node.js >= 18.0.0

### Installation Steps

```bash
# Clone project
git clone <repository-url>
cd archivist-wizard

# Install dependencies
npm install

# Build project
npm run build
```

### Quick Start (5 Minutes)

**Step 1: Build Project**

```bash
npm install
npm run build
```

**Step 2: Prepare Data**

Organize patient data and archived document data in CSV or JSON format:

Patient Data CSV Example (`data/sample-patients.csv`):

```csv
patientId,drgCode,drgName,surgeryCode,surgeryName,admissionDate,dischargeDate
P001,C01A,Cardiac Interventional Surgery,36.06,Cardiac Stent,2024-01-15,2024-01-22
P002,D01A,Appendectomy Surgery,47.01,Appendectomy,2024-01-10,2024-01-15
```

Archived Document CSV Example (`data/sample-archives.csv`):

```csv
patientId,docId,docType,docName,createTime,creator
P001,D001,consent,Stent Consent Form,2024-01-15 10:00,Zhang San
P001,D002,procedure,Stent Procedure Record,2024-01-15 11:00,Li Si
...
```

**Step 3: Run Check**

```bash
# Single patient check (output to terminal)
npm run cli check ./data/sample-patients.csv ./data/sample-archives.csv

# Batch check and output JSON
npm run cli batch ./data/ ./data/ --format json --output result.json

# Generate HTML visual report
npm run cli report result.json --open
```

**Step 4: Interpret Report**

- **Completion Rate**: Actual archived documents / Required documents
- **Missing List**: Lists missing document types and acceptable alternatives
- **Department Warning**: Departments with missing rate > 30% are marked as high-risk

## Command Reference

### check - Single Patient Check

```bash
npm run cli check <patient-data> <archive-data> [options]
```

Arguments:
- `patient-data` - Patient data file path (CSV or JSON)
- `archive-data` - Archived document data file path (CSV or JSON)

Options:
- `--mapping <file>` - Custom rule mapping file path (defaults to data/default-mapping.json)
- `-o, --output <file>` - Output file path (outputs to stdout if not specified)
- `-f, --format <format>` - Output format,可选值：json / text (default text)

### batch - Batch Check

```bash
npm run cli batch <patient-dir> <archive-dir> [options]
```

Arguments:
- `patient-dir` - Patient data directory path (all .csv and .json files in the directory)
- `archive-dir` - Archive data directory path (all .csv and .json files in the directory)

Options:
- `--mapping <file>` - Custom rule mapping file path (defaults to data/default-mapping.json)
- `-o, --output <file>` - Output file path (outputs to stdout if not specified)
- `-f, --format <format>` - Output format,可选值：json / text / csv (default text)
- `--by-dept` - Aggregate missing rate statistics by department
- `--warning-threshold <rate>` - High-risk warning threshold, warns when missing rate exceeds this value (default 0.3, i.e., 30%)
- `--export-csv <file>` - Export check results as CSV file
- `--export-excel <file>` - Export check results as Excel file (with multiple worksheets: patient details, summary, department statistics, high-risk warnings)

### report - Generate HTML Report

```bash
npm run cli report <result-json> [options]
```

Arguments:
- `result-json` - JSON file path output by check/batch command

Options:
- `-t, --template <file>` - Custom HTML template path (uses EJS syntax, defaults to built-in template)
- `-o, --output <file>` - Output file path (default output.html)
- `--open` - Automatically open the report in browser after generation

### watch - Directory Watch (Real-Time Monitoring)

```bash
npm run cli watch <patient-dir> <archive-dir> [options]
```

Arguments:
- `patient-dir` - Patient data directory path
- `archive-dir` - Archive data directory path

Options:
- `--debounce <ms>` - Debounce milliseconds to prevent frequent triggers (default 2000ms)
- `--warning-threshold <rate>` - High-risk warning threshold (default 0.3, i.e., 30%)

Press `q` or `Ctrl+C` to exit watch mode.

### import-mapping - Import Rule Mapping

```bash
npm run cli import-mapping <mapping-file> [options]
```

Arguments:
- `mapping-file` - Custom rule mapping JSON file path

Options:
- `-o, --output <file>` - Output file path (outputs to stdout if not specified)
- `--merge` - Merge with default rules (default is override mode; without this flag, custom rules completely replace default rules)

## Docker Deployment

### Requirements

- Docker >= 20.10.0
- Docker Compose >= 2.0.0 (optional)

### Build and Run with Dockerfile

```bash
# Build image
docker build -t archivist-wizard:latest .

# Run CLI after build
docker run --rm -v $(pwd)/data:/app/data archivist-wizard:latest check ./data/sample-patients.csv ./data/sample-archives.csv
```

### Using Docker Compose

**Step 1: Prepare Data Directory**

Place patient data files and archive data files in a local directory (e.g., `./data`), ensuring the following directory structure:

```
data/
├── sample-patients.csv    # Patient data
├── sample-archives.csv    # Archive data
└── default-mapping.json   # Rule mapping (optional, uses built-in default)
```

**Step 2: Start Container**

```bash
# Build and start container (show help)
docker-compose up

# Single patient check
docker-compose run --rm archivist-wizard check ./data/sample-patients.csv ./data/sample-archives.csv

# Batch check
docker-compose run --rm archivist-wizard batch ./data/ ./data/

# Generate HTML report
docker-compose run --rm -v $(pwd)/output:/app/output archivist-wizard report ./data/result.json --output ./output/report.html
```

**Step 3: Configuration Reference**

Default configuration in docker-compose.yml:

| Environment Variable | Default Value | Description |
|---------|--------|------|
| `LOG_LEVEL` | info | Log level (DEBUG\|INFO\|WARN\|ERROR) |
| `DEFAULT_MAPPING_PATH` | data/default-mapping.json | Default rule mapping path |
| `WATCH_DEBOUNCE_MS` | 2000 | Watch debounce milliseconds |

**Volume Mount Reference:**

- `./data:/app/data:ro` - Read-only mount for patient data directory (required)
- `./output:/app/output` - Read-write mount for output directory (optional, for saving reports)

### Docker Environment Variables

| Variable | Description | Default Value |
|--------|------|--------|
| `NODE_ENV` | Runtime environment | production |
| `LOG_LEVEL` | Log level | info |
| `DEFAULT_MAPPING_PATH` | Rule mapping path | data/default-mapping.json |
| `ARCHIVE_DIR` | Archive data directory | ./data/archives |
| `WATCH_DEBOUNCE_MS` | Watch debounce | 2000 |

## Shell Auto-Completion

This project provides bash and zsh auto-completion scripts, supporting command names, arguments, and file path auto-completion.

### Bash Completion (bash 5.x)

**Installation:**

```bash
# User-level installation (recommended)
mkdir -p ~/.bash_completion.d
cp scripts/completion.sh ~/.bash_completion_d/archivist-wizard
echo "source ~/.bash_completion_d/archivist-wizard" >> ~/.bashrc
source ~/.bashrc

# System-level installation (requires root)
sudo cp scripts/completion.sh /usr/share/bash-completion/completions/archivist-wizard
```

**Verify Installation:**

```bash
source ~/.bashrc   # or reopen terminal
archivist-wizard <TAB><TAB>   # should show check batch report watch import-mapping
archivist-wizard check <TAB><TAB>   # should show file paths and --mapping --output --format options
```

### Zsh Completion (zsh 5.x)

**Installation:**

```bash
# User-level installation (recommended)
mkdir -p ~/.zsh/completion
cp scripts/completion.zsh ~/.zsh/completion/_archivist-wizard
echo "fpath=(~/.zsh/completion \$fpath)" >> ~/.zshrc
autoload -Uz compinit && compinit

# System-level installation (requires root)
sudo cp scripts/completion.zsh /usr/share/zsh/site-functions/_archivist-wizard
```

**Verify Installation:**

```bash
exec zsh   # or reopen terminal
archivist-wizard <TAB>   # should show command list
archivist-wizard check <TAB>   # should show file paths and options
```

### Supported Completion Content

| Command | Completion Content |
|------|---------|
| `archivist-wizard` | Main command list (check, batch, report, watch, import-mapping) |
| `archivist-wizard check` | Patient data files (.csv/.json), archive data files (.csv/.json) |
| `archivist-wizard batch` | Patient data directory, archive data directory |
| `archivist-wizard report` | JSON result file |
| `archivist-wizard watch` | Patient data directory, archive data directory |
| `archivist-wizard import-mapping` | JSON rule mapping file |

## Configuration File

Create a `.env` file (copied from `.env.example`):

```env
LOG_LEVEL=info
DEFAULT_MAPPING_PATH=data/default-mapping.json
ARCHIVE_DIR=./data/archives
WATCH_DEBOUNCE_MS=2000
```

## Rule Mapping Guide

The rule mapping is a JSON array, where each rule contains the following fields:

| Field | Type | Required | Description |
|------|------|------|------|
| `ruleId` | string | Yes | Unique rule identifier |
| `name` | string | Yes | Rule name (used in logs and reports) |
| `conditions` | object | Yes | Matching conditions |
| `conditions.matchType` | string | Yes | Match type: drgPrefix / surgeryCode / orderCode |
| `conditions.value` | string | Yes | Matched code value |
| `requirements` | array | Yes | Document requirement array |
| `requirements[].category` | string | Yes | Document category |
| `requirements[].docType` | string | Yes | Document type |
| `requirements[].docName` | string | Yes | Document name |
| `requirements[].required` | boolean | Yes | Whether required (fixed to true) |
| `requirements[].alternatives` | array | No | Acceptable alternative document types |
| `requirements[].remark` | string | No | Remarks |
| `priority` | number | Yes | Priority (higher number = higher priority, range 1-20) |
| `enabled` | boolean | No | Whether enabled (default true) |

**Complete Example:**

```json
[
  {
    "ruleId": "R001",
    "name": "Cardiac Stent Surgery Document Requirements",
    "conditions": {
      "matchType": "surgeryCode",
      "value": "36.06",
      "description": "Cardiac stent surgery"
    },
    "requirements": [
      {
        "category": "Consent",
        "docType": "consent",
        "docName": "Stent Consent Form",
        "required": true,
        "alternatives": ["Stent Consent Form (Alternative)"]
      },
      {
        "category": "Procedure Record",
        "docType": "procedure",
        "docName": "Stent Procedure Record",
        "required": true
      },
      {
        "category": "Order Sheet",
        "docType": "order",
        "docName": "Post-operative Order Sheet",
        "required": true
      },
      {
        "category": "Progress Note",
        "docType": "progress",
        "docName": "Post-operative Progress Note",
        "required": true
      }
    ],
    "priority": 15,
    "enabled": true
  },
  {
    "ruleId": "R002",
    "name": "Chemotherapy Order Document Requirements",
    "conditions": {
      "matchType": "orderCode",
      "value": "CHEMO",
      "description": "Chemotherapy order"
    },
    "requirements": [
      {
        "category": "Consent",
        "docType": "consent",
        "docName": "Chemotherapy Consent Form",
        "required": true
      },
      {
        "category": "Treatment Plan",
        "docType": "plan",
        "docName": "Chemotherapy Regimen",
        "required": true
      },
      {
        "category": "Progress Note",
        "docType": "progress",
        "docName": "Adverse Reaction Record",
        "required": true,
        "remark": "Record post-chemotherapy adverse reactions"
      }
    ],
    "priority": 18,
    "enabled": true
  }
]
```

## FAQ

**Q: How do I add custom rules?**
A: Use the `import-mapping` command to import a custom rule mapping:
```bash
npm run cli import-mapping ./my-custom-mapping.json --merge --output merged-mapping.json
```
When `--merge` is enabled, custom rules merge with default rules; without it, custom rules completely replace default rules.

**Q: What data formats are supported?**
A: Supports CSV and JSON formats. CSV files need to contain specified column names (patientId, drgCode, surgeryCode, etc.); JSON files need to conform to the Patient data structure (see src/types.ts).

**Q: How do I interpret the missing rate?**
A: Missing rate = Missing documents / Required documents. Departments with missing rate > 30% will trigger high-risk warnings. You can adjust the threshold using the `--warning-threshold` parameter in the batch command.

**Q: How do I adjust the high-risk warning threshold?**
A: Both batch and watch commands support the `--warning-threshold` parameter:
```bash
npm run cli batch ./data/ ./data/ --warning-threshold 0.5   # Set threshold to 50%
npm run cli watch ./data/ ./data/ --warning-threshold 0.2  # Set threshold to 20%
```

**Q: What is the alternatives field in the rule mapping used for?**
A: alternatives defines acceptable alternative document types. For example: stent consent alternatives can include "Stent Consent (Alternative)". When the primary document is missing but the alternative exists, it is not counted as missing.

**Q: Does batch check support department-level statistics?**
A: Yes. Use the `--by-dept` parameter to enable department-level aggregation:
```bash
npm run cli batch ./data/ ./data/ --by-dept --format json
```
The output includes a `deptStats` field showing completion rate, missing count, and missing rate ranking for each department.

**Q: How do I export check results as Excel?**
A: Use the `--export-excel` parameter of the batch command:
```bash
npm run cli batch ./data/ ./data/ --export-excel ./output.xlsx
```
The Excel file contains multiple worksheets: patient details, summary, department statistics (if --by-dept is enabled), and high-risk warnings (if any).

## License

MIT License

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
