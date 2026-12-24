set -l nyerast_cmds build pdf docx view watch clean doctor check audit citations stats init import preset bundle mcp sync-hosts setup uninstall test version help
set -l nyerast_presets standard academic-standard thesis ieee-paper apa7-paper skripsi-4433 ui-skripsi itb-ta ugm-skripsi its-skripsi unpad-skripsi ub-skripsi undip-skripsi unair-skripsi ipb-ppki telkom-ta jurnal-uajy jurnal-standar
set -l nyerast_preset_subcmds list show apply diff validate scan
set -l nyerast_hosts antigravity claude codex opencode kiro grok

complete -c nyerast -f
complete -c nyerast -n "not __fish_seen_subcommand_from $nyerast_cmds" -a "$nyerast_cmds"

complete -c nyerast -n "__fish_seen_subcommand_from init" -l preset -xa "$nyerast_presets"
complete -c nyerast -n "__fish_seen_subcommand_from init" -l lang -xa "en id"
complete -c nyerast -n "__fish_seen_subcommand_from init" -l doc-type -xa "thesis journal"
complete -c nyerast -n "__fish_seen_subcommand_from init" -l list-of-figures -d "Include List of Figures"
complete -c nyerast -n "__fish_seen_subcommand_from init" -l list-of-tables -d "Include List of Tables"
complete -c nyerast -n "__fish_seen_subcommand_from init" -l eject-template -d "Copy layout templates locally"
complete -c nyerast -n "__fish_seen_subcommand_from init" -l overwrite-author-files -d "Overwrite author files"
complete -c nyerast -n "__fish_seen_subcommand_from init" -l force -d "Force overwrite"
complete -c nyerast -n "__fish_seen_subcommand_from init" -F

complete -c nyerast -n "__fish_seen_subcommand_from preset; and not __fish_seen_subcommand_from $nyerast_preset_subcmds" -a "$nyerast_preset_subcmds"
complete -c nyerast -n "__fish_seen_subcommand_from preset; and __fish_seen_subcommand_from show apply diff validate" -a "$nyerast_presets"
complete -c nyerast -n "__fish_seen_subcommand_from preset; and __fish_seen_subcommand_from validate" -l all -d "Validate all presets"
complete -c nyerast -n "__fish_seen_subcommand_from preset; and __fish_seen_subcommand_from scan" -l preset-id -d "Preset ID" -r
complete -c nyerast -n "__fish_seen_subcommand_from preset; and __fish_seen_subcommand_from scan" -l name -d "Preset name" -r
complete -c nyerast -n "__fish_seen_subcommand_from preset; and __fish_seen_subcommand_from scan" -l output-dir -d "Output directory" -r -F
complete -c nyerast -n "__fish_seen_subcommand_from preset; and __fish_seen_subcommand_from scan" -l non-interactive -d "Skip confirmation prompt"
complete -c nyerast -n "__fish_seen_subcommand_from preset; and __fish_seen_subcommand_from scan" -l apply -d "Apply scanned preset"
complete -c nyerast -n "__fish_seen_subcommand_from preset; and __fish_seen_subcommand_from scan" -F

complete -c nyerast -n "__fish_seen_subcommand_from citations; and not __fish_seen_subcommand_from verify" -a "verify"
complete -c nyerast -n "__fish_seen_subcommand_from citations; and __fish_seen_subcommand_from verify" -l bib -d "Custom BibTeX file" -r -F
complete -c nyerast -n "__fish_seen_subcommand_from citations; and __fish_seen_subcommand_from verify" -l json -d "Emit JSON output"
complete -c nyerast -n "__fish_seen_subcommand_from citations; and __fish_seen_subcommand_from verify" -l offline -d "Check local cache only"
complete -c nyerast -n "__fish_seen_subcommand_from citations; and __fish_seen_subcommand_from verify" -l cache -d "DOI cache file" -r -F

complete -c nyerast -n "__fish_seen_subcommand_from audit" -l strict -d "Fail when score exceeds 15"
complete -c nyerast -n "__fish_seen_subcommand_from audit" -l json -d "Emit JSON output"
complete -c nyerast -n "__fish_seen_subcommand_from audit" -l all -d "Audit all Markdown files"
complete -c nyerast -n "__fish_seen_subcommand_from audit" -l dir -d "Target directory" -r -F
complete -c nyerast -n "__fish_seen_subcommand_from doctor check stats" -l json -d "Emit JSON output" -F
complete -c nyerast -n "__fish_seen_subcommand_from import ingest" -s o -l output -d "Output Markdown file" -r -F
complete -c nyerast -n "__fish_seen_subcommand_from import ingest" -l append -d "Append to output file"
complete -c nyerast -n "__fish_seen_subcommand_from sync-hosts" -l all -d "Sync all supported hosts"
complete -c nyerast -n "__fish_seen_subcommand_from sync-hosts" -l hosts -xa "$nyerast_hosts"
complete -c nyerast -n "__fish_seen_subcommand_from setup" -l docker -d "Verify Docker environment"
complete -c nyerast -n "__fish_seen_subcommand_from setup" -l nix -d "Verify Nix flake environment"
complete -c nyerast -n "__fish_seen_subcommand_from build pdf docx view watch clean bundle" -F
