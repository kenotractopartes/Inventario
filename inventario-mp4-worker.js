// Convierte en la computadora de quien abrió el video. Al cerrar el visor se termina el worker.
'use strict';
const coreBase = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core';
async function asset(extension, integrity) {
  const response = await fetch(coreBase + extension, {
    integrity: 'sha384-' + integrity, credentials: 'omit', referrerPolicy: 'no-referrer'
  });
  if (!response.ok) throw new Error('No se pudo cargar el convertidor.');
  return response;
}
async function loadCore() {
  const [script, wasm] = await Promise.all([
    asset('.js', 'sKfkiFtvUk+vexk+0EUhEh366190/4WpgUAsUvaxEfyg7+E1Zt5Y5hrsU808g8Q9'),
    asset('.wasm', 'U1VDhkPYrM3wTCT4/vjSpSsKqG/UjljYrYCI4hBSJ02svbCkxuCi6U6u/peg5vpW')
  ]);
  const source = URL.createObjectURL(new Blob([await script.blob()], {type:'text/javascript'}));
  try { importScripts(source); }
  finally { URL.revokeObjectURL(source); }
  return createFFmpegCore({wasmBinary: await wasm.arrayBuffer()});
}
async function prepare(url) {
  const [core, response] = await Promise.all([loadCore(), fetch(url)]);
  if (!response.ok) throw new Error('No se pudo cargar el original.');
  const original = await response.blob();
  const fs = core.FS;
  fs.mkdir('/media');
  fs.mount(fs.filesystems.WORKERFS, {blobs:[{name:'original', data:original}]}, '/media');
  const input = '/media/original';
  core.ffprobe('-v','error','-show_streams','-of','json','-o','sondeo', input);
  // Esta compilación escribe el JSON incluso cuando ffprobe devuelve -1.
  const tracks = JSON.parse(fs.readFile('sondeo', {encoding:'utf8'})).streams;
  const picture = tracks.find(s => s.codec_type === 'video' && !s.disposition.attached_pic);
  const sound = tracks.find(s => s.codec_type === 'audio');
  if (!picture) throw new Error('El archivo no contiene video.');
  const copyPicture = picture.codec_name === 'h264' && ['yuv420p','yuvj420p'].includes(picture.pix_fmt);
  const copySound = !sound || sound.codec_name === 'aac';
  const header = String.fromCharCode(...new Uint8Array(await original.slice(4,12).arrayBuffer()));
  if (/^ftyp(isom|iso2|mp41|mp42|avc1)$/.test(header) && copyPicture && copySound &&
      tracks.length === (sound ? 2 : 1)) return original.slice(0, original.size, 'video/mp4');
  const args = ['-i',input,'-map','0:' + picture.index];
  if (sound) args.push('-map','0:' + sound.index);
  if (copyPicture) args.push('-c:v','copy');
  else args.push('-c:v','libx264','-preset','ultrafast','-crf','18','-pix_fmt','yuv420p',
    '-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2');
  if (sound) args.push('-c:a',copySound ? 'copy' : 'aac');
  if (sound && !copySound) args.push('-b:a','160k');
  let last = -1;
  core.setProgress(({progress}) => {
    const percent = Math.max(0,Math.min(99,Math.floor(progress * 100)));
    if (percent > last) { last = percent; postMessage({percent}); }
  });
  core.reset();
  if (core.exec(...args,'-movflags','+faststart','out.mp4') !== 0) {
    throw new Error('No se pudo convertir este video.');
  }
  return new Blob([fs.readFile('out.mp4')], {type:'video/mp4'});
}
self.onmessage = async ({data}) => {
  try { postMessage({file:await prepare(data.url)}); }
  catch (_) { postMessage({failed:true}); }
};
