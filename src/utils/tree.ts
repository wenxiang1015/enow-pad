import type { SysTreeData } from '@/types/system/treeData'

/**
 * 扁平列表转树（对齐 ruoyi-ui main.js toTree）
 */
export function toTree<T extends { id?: number, pid?: number, children?: T[] }>(
  list: T[],
  pid: number = 0,
): T[] {
  return list.filter((item) => {
    if (item.pid === pid) {
      const children = toTree(list, item.id as number)
      if (children && children.length > 0)
        item.children = children
      return true
    }
    return false
  })
}

/** 将原因树压平为可选叶子（无子节点的一级也可选） */
export function flattenTreeSelectOptions(
  tree: SysTreeData[],
  parentLabel = '',
): { value: string, label: string }[] {
  const result: { value: string, label: string }[] = []
  for (const node of tree) {
    if (!node?.id)
      continue
    const label = parentLabel ? `${parentLabel} / ${node.label || ''}` : (node.label || '')
    if (node.children && node.children.length > 0) {
      result.push(...flattenTreeSelectOptions(node.children, label))
    }
    else {
      result.push({ value: String(node.id), label })
    }
  }
  return result
}

/** 在扁平列表中按 id 查找节点标签（含父级拼接） */
export function findTreeNodeLabel(list: SysTreeData[], id?: number | string | null): string {
  if (id == null || id === '')
    return ''
  const nid = Number(id)
  const map = new Map<number, SysTreeData>()
  for (const item of list) {
    if (item.id != null)
      map.set(item.id, item)
  }
  const node = map.get(nid)
  if (!node)
    return ''
  if (node.pid && node.pid > 0) {
    const parent = map.get(node.pid)
    if (parent?.label)
      return `${parent.label} / ${node.label || ''}`
  }
  return node.label || ''
}

const TRANSFER_REASON = '转工单'

/** 名称里包含「转工单」，父级/子级拼在一起也算 */
export function isTransferLabel(label?: string | null): boolean {
  return String(label || '').includes(TRANSFER_REASON)
}

/** 当前节点或上一级是转工单 */
export function isTransferReason(list: SysTreeData[], id?: number | string | null): boolean {
  if (id == null || id === '')
    return false
  const map = new Map<string, SysTreeData>()
  for (const item of list) {
    if (item.id != null)
      map.set(String(item.id), item)
  }
  const node = map.get(String(id))
  if (!node)
    return false
  if (isTransferLabel(node.label) || isTransferLabel(node.parentLabel))
    return true
  const parent = node.pid == null ? undefined : map.get(String(node.pid))
  return isTransferLabel(parent?.label)
}