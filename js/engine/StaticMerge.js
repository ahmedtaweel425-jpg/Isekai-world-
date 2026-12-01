import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/jsm/utils/BufferGeometryUtils.js';

// ================================================================================================
// Expansion 8.1 · Static merge: buildings made of many baked pieces (e.g. the Colosseum's 28 pillar
// segments) are merged once at load into one mesh per material, so a whole structure costs 1–2
// draw calls instead of dozens. Only static MeshKit groups (userData.joint) are touched.
// ================================================================================================
export function mergeStatic(scene, minPieces = 6) {
  let saved = 0;
  for (const root of [...scene.children]) {
    if (!root.userData.joint || root.isInstancedMesh || root.userData.noMerge) continue;
    const meshes = []; root.updateMatrixWorld(true);
    root.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh && o !== root && o.geometry?.attributes.position) meshes.push(o); });
    if (meshes.length < minPieces) continue;
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), byMat = new Map();
    for (const m of meshes) { const k = m.material; if (!byMat.has(k)) byMat.set(k, []); byMat.get(k).push(m); }
    for (const [mat, list] of byMat) {
      if (list.length < 2) continue;
      const keys = Object.keys(list[0].geometry.attributes).sort().join();
      if (list.some((m) => Object.keys(m.geometry.attributes).sort().join() !== keys || !!m.geometry.index !== !!list[0].geometry.index)) continue;
      const geos = list.map((m) => m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)));
      const merged = mergeGeometries(geos, false); if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, mat);
      const ref = list[0]; mesh.castShadow = ref.castShadow; mesh.receiveShadow = ref.receiveShadow; mesh.visible = ref.visible; Object.assign(mesh.userData, ref.userData, { merged: true });
      root.add(mesh);
      for (const m of list) m.removeFromParent();
      saved += list.length - 1;
    }
  }
  return saved;
}
