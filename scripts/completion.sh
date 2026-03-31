#!/bin/bash
# archivist-wizard Bash Shell Completion
# 支持 bash 5.x
# 安装方法：
#   # 系统级安装（需要 root）
#   sudo cp completion.sh /usr/share/bash-completion/completions/archivist-wizard
#
#   # 用户级安装
#   mkdir -p ~/.bash_completion.d
#   cp completion.sh ~/.bash_completion_d/archivist-wizard
#   echo "source ~/.bash_completion_d/archivist-wizard" >> ~/.bashrc
#   source ~/.bashrc

_archivist_wizard() {
    local cur prev words cword
    _init_completion || return

    # 主命令列表
    local commands="check batch report watch import-mapping"

    # check 命令的选项
    local check_opts="--mapping --output --format"

    # batch 命令的选项
    local batch_opts="--mapping --output --format --by-dept --warning-threshold --export-csv --export-excel"

    # report 命令的选项
    local report_opts="--output --template --open"

    # import-mapping 命令的选项
    local import_mapping_opts="--output --merge"

    # watch 命令的选项
    local watch_opts="--mapping --debounce --warning-threshold"

    # 全局选项
    local global_opts="--help --version"

    # 分析当前命令上下文
    if [[ ${#words[@]} -eq 1 ]] || [[ "${words[1]}" == --* ]]; then
        # 第一个词或已输入选项时，提示主命令
        if [[ "$cur" == -* ]]; then
            COMPREPLY=($(compgen -W "$global_opts" -- "$cur"))
        else
            COMPREPLY=($(compgen -W "$commands" -- "$cur"))
        fi
        return
    fi

    local command="${words[1]}"

    case "$command" in
        check)
            # check <patient-data> <archive-data>
            if [[ ${#words[@]} -eq 2 ]]; then
                # 提示患者数据文件
                _filedir '@(csv|json)'
            elif [[ ${#words[@]} -eq 3 ]]; then
                # 提示归档数据文件
                _filedir '@(csv|json)'
            else
                # 提示 check 命令的选项
                COMPREPLY=($(compgen -W "$check_opts" -- "$cur"))
            fi
            ;;

        batch)
            # batch <patient-dir> <archive-dir>
            if [[ ${#words[@]} -eq 2 ]]; then
                # 提示患者目录
                _filedir -d
            elif [[ ${#words[@]} -eq 3 ]]; then
                # 提示归档目录
                _filedir -d
            else
                # 提示 batch 命令的选项
                COMPREPLY=($(compgen -W "$batch_opts" -- "$cur"))
            fi
            ;;

        report)
            # report <result-json>
            if [[ ${#words[@]} -eq 2 ]]; then
                # 提示 JSON 文件
                _filedir '@(json)'
            else
                # 提示 report 命令的选项
                COMPREPLY=($(compgen -W "$report_opts" -- "$cur"))
            fi
            ;;

        watch)
            # watch <patient-dir> <archive-dir>
            if [[ ${#words[@]} -eq 2 ]]; then
                # 提示患者目录
                _filedir -d
            elif [[ ${#words[@]} -eq 3 ]]; then
                # 提示归档目录
                _filedir -d
            else
                # 提示 watch 命令的选项
                COMPREPLY=($(compgen -W "$watch_opts" -- "$cur"))
            fi
            ;;

        import-mapping)
            # import-mapping <mapping-file>
            if [[ ${#words[@]} -eq 2 ]]; then
                # 提示 JSON 文件
                _filedir '@(json)'
            else
                # 提示 import-mapping 命令的选项
                COMPREPLY=($(compgen -W "$import_mapping_opts" -- "$cur"))
            fi
            ;;
    esac
}

# 注册补全函数
complete -F _archivist_wizard archivist-wizard
