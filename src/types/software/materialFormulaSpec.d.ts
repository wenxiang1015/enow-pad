/** 配方 SPEC 检测项目（jcxmJson 单项） */
export interface MaterialFormulaSpecItem {
  id?: string | number
  type?: string
  label?: string
  standard?: string
  methodTemplate?: string
  methodCode?: string
  standardVal?: string
  frequency?: string
}

/** t_un_material_formula_spec 记录 */
export interface MaterialFormulaSpec {
  id?: number
  type?: string | number
  fromType?: string | number
  jcxmJson?: string
  ceshiyangpihao?: string
  operator?: string
  createdTime?: string
}