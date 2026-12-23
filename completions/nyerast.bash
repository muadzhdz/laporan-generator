_nyerast_completions() {
    local cur prev words cword
    _init_completion || return

    local commands="mcp build pdf docx init import preset stats audit citations doctor bundle setup sync-hosts uninstall check test view watch clean version help"
    local presets="standard academic-standard thesis ieee-paper apa7-paper skripsi-4433 ui-skripsi itb-ta ugm-skripsi its-skripsi unpad-skripsi ub-skripsi undip-skripsi unair-skripsi ipb-ppki telkom-ta jurnal-uajy jurnal-standar"
    local preset_subcmds="list scan show diff validate apply"

    if [[ $cword -eq 1 ]]; then
        COMPREPLY=( $(compgen -W "$commands" -- "$cur") )
        return 0
    fi

    case "${words[1]}" in
        init)
            if [[ "$prev" == "--preset" ]]; then
                COMPREPLY=( $(compgen -W "$presets" -- "$cur") )
            elif [[ "$prev" == "--lang" ]]; then
                COMPREPLY=( $(compgen -W "en id" -- "$cur") )
            elif [[ "$prev" == "--doc-type" ]]; then
                COMPREPLY=( $(compgen -W "thesis journal" -- "$cur") )
            elif [[ "$cur" == -* ]]; then
                COMPREPLY=( $(compgen -W "--preset --lang --doc-type --list-of-figures --list-of-tables --eject-template --overwrite-author-files --force -h --help" -- "$cur") )
            else
                COMPREPLY=( $(compgen -d -- "$cur") )
            fi
            return 0
            ;;
        preset)
            if [[ $cword -eq 2 ]]; then
                COMPREPLY=( $(compgen -W "$preset_subcmds" -- "$cur") )
                return 0
            elif [[ $cword -ge 3 ]]; then
                case "${words[2]}" in
                    show|apply|diff|validate)
                        COMPREPLY=( $(compgen -W "$presets --all" -- "$cur") )
                        return 0
                        ;;
                    scan)
                        if [[ "$cur" == -* ]]; then
                            COMPREPLY=( $(compgen -W "--preset-id --name --output-dir --non-interactive --apply" -- "$cur") )
                        else
                            COMPREPLY=( $(compgen -f -X '!*.pdf' -- "$cur") )
                        fi
                        return 0
                        ;;
                esac
            fi
            ;;
        citations)
            if [[ $cword -eq 2 ]]; then
                COMPREPLY=( $(compgen -W "verify" -- "$cur") )
                return 0
            elif [[ "$cur" == -* ]]; then
                COMPREPLY=( $(compgen -W "--bib --json --offline --cache" -- "$cur") )
                return 0
            fi
            ;;
        audit)
            if [[ "$cur" == -* ]]; then
                COMPREPLY=( $(compgen -W "--strict --json --all --dir" -- "$cur") )
            else
                COMPREPLY=( $(compgen -f -- "$cur") )
            fi
            return 0
            ;;
        doctor|check|stats)
            if [[ "$cur" == -* ]]; then
                COMPREPLY=( $(compgen -W "--json" -- "$cur") )
            else
                COMPREPLY=( $(compgen -d -- "$cur") )
            fi
            return 0
            ;;
        import|ingest)
            if [[ "$cur" == -* ]]; then
                COMPREPLY=( $(compgen -W "-o --output --append" -- "$cur") )
            else
                COMPREPLY=( $(compgen -f -- "$cur") )
            fi
            return 0
            ;;
        sync-hosts)
            if [[ "$prev" == "--hosts" ]]; then
                COMPREPLY=( $(compgen -W "antigravity claude codex opencode kiro grok" -- "$cur") )
            elif [[ "$cur" == -* ]]; then
                COMPREPLY=( $(compgen -W "--hosts" -- "$cur") )
            fi
            return 0
            ;;
        setup)
            if [[ "$cur" == -* ]]; then
                COMPREPLY=( $(compgen -W "--docker --nix" -- "$cur") )
            fi
            return 0
            ;;
        build|pdf|docx|view|watch|clean|bundle)
            if [[ "$cur" == -* ]]; then
                COMPREPLY=( $(compgen -W "-h --help" -- "$cur") )
            else
                COMPREPLY=( $(compgen -d -- "$cur") )
            fi
            return 0
            ;;
    esac
}

complete -F _nyerast_completions nyerast
