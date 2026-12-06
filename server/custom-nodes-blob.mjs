/**
 * 可选的 Vercel Blob 存储：仍然是同一个 custom-nodes.json 文档，
 * 只是把文件放到 Vercel 的对象存储里，解决 Functions 文件系统只读的问题。
 *
 * 未配置 BLOB_READ_WRITE_TOKEN 时完全不启用，API 回退到本地 JSON 文件。
 */
import { get, put } from '@vercel/blob';
import { buildCustomNode, CustomNodeError } from './custom-nodes.mjs';

const BLOB_PATH = 'custom-nodes.json';
const token = process.env.BLOB_READ_WRITE_TOKEN || undefined;

export function blobConfigured() {
  // OIDC 连接默认只注入 BLOB_STORE_ID + VERCEL_OIDC_TOKEN；
  // 只有手动勾选 read-write token 时才会有 BLOB_READ_WRITE_TOKEN。
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}

async function readBlobStore() {
  try {
    const result = await get(BLOB_PATH, {
      access: 'public',
      useCache: false,
      ...(token ? { token } : {}),
    });
    if (!result || result.statusCode !== 200) return { nodes: [] };
    const raw = await new Response(result.stream).text();
    const data = JSON.parse(raw);
    return { nodes: Array.isArray(data.nodes) ? data.nodes : [] };
  } catch (error) {
    if (error?.name === 'BlobNotFoundError' || error?.statusCode === 404) {
      return { nodes: [] };
    }
    throw error;
  }
}

export async function listBlobNodes() {
  const store = await readBlobStore();
  return store.nodes;
}

export async function addBlobNode(input, { authorName = '' } = {}) {
  const store = await readBlobStore();
  const record = buildCustomNode(input, {
    authorName,
    existingNodes: store.nodes,
  });
  store.nodes.push(record);
  await writeBlobStore(store);
  return record;
}

async function writeBlobStore(store) {
  try {
    await put(BLOB_PATH, `${JSON.stringify({ nodes: store.nodes }, null, 2)}\n`, {
      access: 'public',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
      cacheControlMaxAge: 60,
      ...(token ? { token } : {}),
    });
  } catch (error) {
    throw new CustomNodeError('Vercel Blob 写入失败，请检查 Blob Store 配置。', {
      status: 502,
      code: 'BLOB_WRITE_FAILED',
    });
  }
}

export async function removeBlobNode(id, { authorName = '' } = {}) {
  const store = await readBlobStore();
  const index = store.nodes.findIndex((record) => record?.node?.id === id);
  if (index < 0) {
    throw new CustomNodeError('没有找到这个自定义节点。', {
      status: 404,
      code: 'NOT_FOUND',
    });
  }
  const record = store.nodes[index];
  if (authorName && record.authorName && record.authorName !== authorName) {
    throw new CustomNodeError('只能删除自己新增的节点。', {
      status: 403,
      code: 'FORBIDDEN',
    });
  }
  store.nodes.splice(index, 1);
  await writeBlobStore(store);
  return record;
}
