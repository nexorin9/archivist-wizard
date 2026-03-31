#!/bin/zsh
# archivist-wizard Zsh Shell Completion
# 支持 zsh 5.x
# 安装方法：
#   # 系统级安装（需要 root）
#   sudo cp completion.zsh /usr/share/zsh/site-functions/_archivist-wizard
#
#   # 用户级安装
#   mkdir -p ~/.zsh/completion
#   cp completion.zsh ~/.zsh/completion/_archivist-wizard
#   echo "fpath=(~/.zsh/completion \$fpath)" >> ~/.zshrc
#   autoload -Uz compinit && compinit

# 主命令列表
local -a commands
commands=(
    'check:检查单个患者的归档完整性'
    'batch:批量检查多个患者的归档完整性'
    'report:生成HTML可视化报告'
    'watch:监听目录自动检查'
    'import-mapping:验证并导入自定义规则映射表'
)

# check 命令选项
local -a check_opts
check_opts=(
    '--mapping[自定义规则映射表路径]'
    '--output[输出文件路径]'
    '--format[输出格式: json, text]:format:(json text)'
)

# batch 命令选项
local -a batch_opts
batch_opts=(
    '--mapping[自定义规则映射表路径]'
    '--output[输出文件路径]'
    '--format[输出格式: json, text, csv]:format:(json text csv)'
    '--by-dept[按科室维度聚合统计]'
    '--warning-threshold[高风险预警阈值 (0-1)]'
    '--export-csv[导出结果为CSV文件]'
    '--export-excel[导出结果为Excel文件]'
)

# report 命令选项
local -a report_opts
report_opts=(
    '--output[输出文件路径]:output file:_files -g "*.json"'
    '--template[自定义HTML模板路径]:template file:_files -g "*.ejs"'
    '--open[生成后自动用浏览器打开]'
)

# import-mapping 命令选项
local -a import_mapping_opts
import_mapping_opts=(
    '--output[输出合并后的规则表路径]'
    '--merge[与默认规则合并]'
)

# watch 命令选项
local -a watch_opts
watch_opts=(
    '--mapping[自定义规则映射表路径]'
    '--debounce[防抖毫秒数 (ms)]'
    '--warning-threshold[高风险预警阈值 (0-1)]'
)

# 全局选项
local -a global_opts
global_opts=(
    '--help[显示帮助信息]'
    '--version[显示版本信息]'
)

# 获取当前命令上下文
local context state line
local -A opt_args

_arguments -s $global_opts

# 分析当前输入的词
if [[ ${#words[@]} -eq 1 ]] || [[ "${words[1]}" == -* ]]; then
    # 第一个词或已输入选项时，提示主命令
    if [[ "${words[1]}" == -* ]]; then
        _describe 'global options' global_opts
    else
        _describe 'commands' commands
    fi
    return
fi

local command="${words[1]}"

case "$command" in
    check)
        # check <patient-data> <archive-data>
        if [[ ${#words[@]} -eq 2 ]]; then
            _files -g "*.@(csv|json)"
        elif [[ ${#words[@]} -eq 3 ]]; then
            _files -g "*.@(csv|json)"
        else
            _arguments -s $check_opts
        fi
        ;;

    batch)
        # batch <patient-dir> <archive-dir>
        if [[ ${#words[@]} -eq 2 ]]; then
            _directories
        elif [[ ${#words[@]} -eq 3 ]]; then
            _directories
        else
            _arguments -s $batch_opts
        fi
        ;;

    report)
        # report <result-json>
        if [[ ${#words[@]} -eq 2 ]]; then
            _files -g "*.json"
        else
            _arguments -s $report_opts
        fi
        ;;

    watch)
        # watch <patient-dir> <archive-dir>
        if [[ ${#words[@]} -eq 2 ]]; then
            _directories
        elif [[ ${#words[@]} -eq 3 ]]; then
            _directories
        else
            _arguments -s $watch_opts
        fi
        ;;

    import-mapping)
        # import-mapping <mapping-file>
        if [[ ${#words[@]} -eq 2 ]]; then
            _files -g "*.json"
        else
            _arguments -s $import_mapping_opts
        fi
        ;;
esac

return 0
