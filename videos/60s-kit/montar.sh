#!/bin/bash
# ../60s-kit/montar.sh <slug> <trilha.py>  (rodar dentro da pasta do episódio)
# CORPO=1 usa um out/body.mp4 já pronto (ex.: depois de recuperar um render interrompido).
# Junta as 3 partes (58 s) + vinheta zuum. (2 s) com o cronômetro por cima, mixa o áudio e normaliza em -14 LUFS.
set -e; S=$1; VIN=/mnt/project-files/branding/intro-zuum-1080x1920.mp4
[ -n "$CORPO" ] || printf "file 'part_0.mp4'\nfile 'part_1.mp4'\nfile 'part_2.mp4'\n" > out/parts.txt
[ -n "$CORPO" ] || ffmpeg -v error -y -f concat -safe 0 -i out/parts.txt -c copy out/body.mp4
python3 "$2"
ffmpeg -v error -y -i out/body.mp4 -i "$VIN" -framerate 60 -i out/ovl/%04d.png -i out/mix_body.wav -i out/mix_end.wav -filter_complex "
[1:v]fps=60,format=yuv420p,setsar=1[vin];[2:v]format=rgba[ov];[vin][ov]overlay=0:0:format=auto,format=yuv420p[end];
[0:v]setsar=1[b];[b][end]concat=n=2:v=1:a=0[v];
[1:a]aresample=48000,volume=0.7[va];[va][4:a]amix=inputs=2:normalize=0[ea];[3:a][ea]concat=n=2:v=0:a=1,loudnorm=I=-14:TP=-1:LRA=11[a]" \
 -map "[v]" -map "[a]" -c:v libx264 -preset medium -b:v 9M -maxrate 12M -bufsize 18M -pix_fmt yuv420p -r 60 -c:a aac -b:a 192k -ar 48000 -movflags +faststart -t 60 "out/$S.mp4"
# cópia leve pra página (menos de 32 MB)
mkdir -p pagina; ffmpeg -v error -y -i "out/$S.mp4" -c:v libx264 -preset medium -b:v 3650k -pass 1 -passlogfile out/p2 -an -f null /dev/null
ffmpeg -v error -y -i "out/$S.mp4" -c:v libx264 -preset medium -b:v 3650k -maxrate 6M -bufsize 9M -pass 2 -passlogfile out/p2 -c:a aac -b:a 160k -movflags +faststart "pagina/$S.mp4"
ffprobe -v error -show_entries format=duration,size:stream=codec_type,r_frame_rate,width,height -of compact "out/$S.mp4"; ls -la pagina
ffmpeg -hide_banner -i "out/$S.mp4" -af ebur128=peak=true -vn -f null - 2>&1 | grep -E "^ +(I|Peak|LRA):" 
