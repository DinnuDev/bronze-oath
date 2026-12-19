// Compress every GLB in public/assets (quantised vertices + meshopt). Run after the Blender scripts:
//   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer && node tools/blender/pack.mjs
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { reorder, weld, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { readdirSync, statSync } from 'node:fs';
const dir = process.argv[2] || 'public/assets';
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
for (const f of readdirSync(dir).filter((x) => x.endsWith('.glb'))) {
  const p = `${dir}/${f}`, a = statSync(p).size, doc = await io.read(p);
  if (doc.getRoot().listExtensionsUsed().some((e) => e.extensionName === 'EXT_meshopt_compression')) continue;
  // positions stay float so skin bind matrices and instancing need no extra transform; everything else is packed
  for (const m of doc.getRoot().listMeshes()) for (const pr of m.listPrimitives()) for (const s of pr.listSemantics()) {
    const acc = pr.getAttribute(s), n = acc.getElementSize(), src = acc.getArray();
    if (s === 'NORMAL') { const o = new Int8Array(src.length); for (let i = 0; i < o.length; i++) o[i] = Math.round(src[i] * 127); acc.setArray(o).setNormalized(true); }
    else if (s === 'TEXCOORD_0' && src instanceof Float32Array && src.every((v) => v >= 0 && v <= 1)) { const o = new Uint16Array(src.length); for (let i = 0; i < o.length; i++) o[i] = Math.round(src[i] * 65535); acc.setArray(o).setNormalized(true); }
    else if (s === 'WEIGHTS_0' && src instanceof Float32Array) { const o = new Uint8Array(src.length); for (let i = 0; i < src.length; i += n) { let t = 0, k = 0; for (let j = 0; j < n; j++) { o[i + j] = Math.round(src[i + j] * 255); t += o[i + j]; if (o[i + j] > o[i + k]) k = j; } o[i + k] += 255 - t; } acc.setArray(o).setNormalized(true); }
  }
  await doc.transform(dedup(), weld(), reorder({ encoder: MeshoptEncoder, target: 'performance' }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io.write(p, doc);
  console.log(f, (a / 1024) | 0, '->', (statSync(p).size / 1024) | 0, 'KB');
}
