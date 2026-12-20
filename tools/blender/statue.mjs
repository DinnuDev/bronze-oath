import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'; import { weld, simplify, reorder } from '@gltf-transform/functions'; import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const d = await io.read(process.argv[2]); for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) console.log('in', p.getIndices().getCount() / 3);
await d.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.3, error: 0.012 }), reorder({ encoder: MeshoptEncoder }));
for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) console.log('out', p.getIndices().getCount() / 3);
await io.write(process.argv[3], d);
