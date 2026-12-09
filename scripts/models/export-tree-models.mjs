import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { TREE_MODELS, createReferenceTreeGeometry } from '../../src/reference-trees.js';

const output = new URL('../../exports/models/', import.meta.url);
await mkdir(output, { recursive: true });
const align = n => (n + 3) & ~3;

function exportGlb(geometry, name) {
  const chunks = [], views = [], accessors = [];
  let offset = 0;
  function attribute(array, itemSize, type, target, bounds) {
    const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
    const view = views.length;
    views.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target });
    chunks.push(bytes, Buffer.alloc(align(bytes.length) - bytes.length));
    offset += align(bytes.length);
    const accessor = accessors.length;
    accessors.push({ bufferView: view, componentType: type, count: array.length / itemSize,
      type: itemSize === 3 ? 'VEC3' : 'SCALAR', ...bounds });
    return accessor;
  }
  const attributes = {};
  const bounds = geometry.boundingBox;
  attributes.POSITION = attribute(geometry.attributes.position.array, 3, 5126, 34962,
    { min: bounds.min.toArray(), max: bounds.max.toArray() });
  attributes.NORMAL = attribute(geometry.attributes.normal.array, 3, 5126, 34962);
  attributes.COLOR_0 = attribute(geometry.attributes.color.array, 3, 5126, 34962);
  const indexArray = geometry.index.array;
  const indices = attribute(indexArray, 1, indexArray instanceof Uint16Array ? 5123 : 5125, 34963);
  const document = {
    asset: { version: '2.0', generator: 'ForestMate authored tree models' },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name, mesh: 0 }],
    meshes: [{ name, primitives: [{ attributes, indices, material: 0 }] }],
    materials: [{ name: 'Block colors', pbrMetallicRoughness: { baseColorFactor: [1,1,1,1], metallicFactor: 0, roughnessFactor: 1 } }],
    buffers: [{ byteLength: offset }], bufferViews: views, accessors,
  };
  const source = Buffer.from(JSON.stringify(document)), json = Buffer.alloc(align(source.length), 0x20);
  source.copy(json);
  const binary = Buffer.concat(chunks), result = Buffer.alloc(12 + 8 + json.length + 8 + binary.length);
  result.writeUInt32LE(0x46546c67, 0); result.writeUInt32LE(2, 4); result.writeUInt32LE(result.length, 8);
  result.writeUInt32LE(json.length, 12); result.writeUInt32LE(0x4e4f534a, 16); json.copy(result, 20);
  const start = 20 + json.length;
  result.writeUInt32LE(binary.length, start); result.writeUInt32LE(0x004e4942, start + 4); binary.copy(result, start + 8);
  return result;
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(files) {
  const local = [], directory = []; let offset = 0;
  for (const { name, bytes } of files) {
    const filename = Buffer.from(name), data = deflateRawSync(bytes), crc = crc32(bytes);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0); header.writeUInt16LE(20, 4); header.writeUInt16LE(0x800, 6);
    header.writeUInt16LE(8, 8); header.writeUInt16LE(33, 12); header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(data.length, 18); header.writeUInt32LE(bytes.length, 22); header.writeUInt16LE(filename.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 4); entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0x800, 8); entry.writeUInt16LE(8, 10); entry.writeUInt16LE(33, 14);
    entry.writeUInt32LE(crc, 16); entry.writeUInt32LE(data.length, 20); entry.writeUInt32LE(bytes.length, 24);
    entry.writeUInt16LE(filename.length, 28); entry.writeUInt32LE(offset, 42);
    local.push(header, filename, data); directory.push(entry, filename);
    offset += header.length + filename.length + data.length;
  }
  const central = Buffer.concat(directory), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(central.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, central, end]);
}

const files = [], manifest = [];
for (const spec of TREE_MODELS) {
  const geometry = createReferenceTreeGeometry(spec.id), bytes = exportGlb(geometry, `${spec.code} ${spec.name}`);
  const filename = `${spec.id}.glb`;
  await writeFile(new URL(filename, output), bytes);
  files.push({ name: filename, bytes });
  manifest.push({ ...spec, filename, height: geometry.boundingBox.max.y,
    triangles: geometry.index.count / 3, ...geometry.userData });
  geometry.dispose();
}
const metadata = Buffer.from(JSON.stringify({ count: TREE_MODELS.length, models: manifest }, null, 2));
await writeFile(new URL('manifest.json', output), metadata);
files.push({ name: 'manifest.json', bytes: metadata });
files.push({ name: 'README.txt', bytes: Buffer.from('ForestMate tree models\nA1-A6: violet trees. B1-B4: snow-covered conifers.\nFormat: glTF 2.0 binary (.glb), Y up, trunk base at Y=0, vertex colors and baked ambient occlusion.\n') });
await writeFile(new URL('forestmate-tree-models.zip', output), zip(files));
console.log(`Exported ${manifest.length} connected tree models and ZIP to ${fileURLToPath(output)}`);
