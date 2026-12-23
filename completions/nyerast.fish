set -l nyerast_cmds build pdf docx view watch clean doctor check audit citations stats init import preset bundle mcp sync-hosts setup uninstall test version help
set -l nyerast_presets standard academic-standard thesis ieee-paper apa7-paper skripsi-4433 ui-skripsi itb-ta ugm-skripsi its-skripsi unpad-skripsi ub-skripsi undip-skripsi unair-skripsi ipb-ppki telkom-ta jurnal-uajy jurnal-standar
set -l nyerast_preset_subcmds list show apply diff validate scan

complete -c nyerast -f
complete -c nyerast -n "not __fish_seen_subcommand_from $nyerast_cmds" -a "$nyerast_cmds"
complete -c nyerast -n "__fish_seen_subcommand_from preset; and not __fish_seen_subcommand_from $nyerast_preset_subcmds" -a "$nyerast_preset_subcmds"
complete -c nyerast -n "__fish_seen_subcommand_from preset; and __fish_seen_subcommand_from show apply diff validate" -a "$nyerast_presets"
complete -c nyerast -n "__fish_seen_subcommand_from citations" -a "verify"
complete -c nyerast -n "__fish_seen_subcommand_from import ingest" -F
