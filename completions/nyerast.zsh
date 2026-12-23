#compdef nyerast

_nyerast() {
    local -a commands presets preset_subcmds
    commands=(
        'build:Compile PDF and Word DOCX simultaneously'
        'pdf:Compile PDF via Typst engine'
        'docx:Compile Microsoft Word DOCX'
        'view:Open Document.pdf in system viewer'
        'watch:Watch project files and rebuild PDF'
        'clean:Remove generated build artifacts'
        'doctor:Audit dependencies, images, syntax, and citations'
        'check:Alias for doctor'
        'audit:Analyze writing-pattern heuristics'
        'citations:Verify DOI citations via Crossref'
        'stats:Compute word count and page estimates'
        'init:Initialize a new academic workspace'
        'import:Convert external documents to Markdown'
        'preset:Manage academic formatting presets'
        'bundle:Package document deliverables into a zip archive'
        'mcp:Start the native MCP stdio server'
        'sync-hosts:Sync MCP server and skills to AI hosts'
        'setup:Install system dependencies'
        'uninstall:Remove AI host integrations'
        'test:Run automated test suite'
        'version:Print CLI version'
        'help:Show help message'
    )
    presets=(standard academic-standard thesis ieee-paper apa7-paper skripsi-4433 ui-skripsi itb-ta ugm-skripsi its-skripsi unpad-skripsi ub-skripsi undip-skripsi unair-skripsi ipb-ppki telkom-ta jurnal-uajy jurnal-standar)
    preset_subcmds=(
        'list:List all presets'
        'show:Show preset YAML details'
        'apply:Apply preset to metadata.yml'
        'diff:Compare two presets'
        'validate:Validate preset YAML schema'
        'scan:Scan a guideline PDF'
    )

    _arguments -C \
        '1:command:->cmd' \
        '*::arg:->args'

    case "$state" in
        cmd)
            _describe 'command' commands
            ;;
        args)
            case "$words[1]" in
                preset)
                    if (( CURRENT == 2 )); then
                        _describe 'preset subcommand' preset_subcmds
                    else
                        case "$words[2]" in
                            show|apply|diff|validate)
                                compadd -a presets
                                ;;
                            scan)
                                _files -g '*.pdf'
                                ;;
                        esac
                    fi
                    ;;
                citations)
                    if (( CURRENT == 2 )); then
                        compadd verify
                    fi
                    ;;
                import|ingest)
                    _files
                    ;;
            esac
            ;;
    esac
}

_nyerast "$@"
