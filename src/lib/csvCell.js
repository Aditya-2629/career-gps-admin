// Round35: admin client-side CSV export (ghost-leads fallback +
// selected-leads) sirf quote karta tha — candidate-controlled naam/
// email/role "=cmd" se shuru ho to Excel/Sheets mein formula ban
// jaata tha, jabki backend export Round9/26 se formula-safe tha.
// Backend utils/csvEscape.js ka exact mirror: ' prefix neutral karta
// hai, asal value dikhta rehta hai.
export function csvCell(v) {
  if (v === null || v === undefined) return '""'
  if (typeof v === 'object' && !(v instanceof Date)) return '""' // Round47: [object Object] export cell
  let s = String(v)
  if (/^[\s\uFEFF]*[=+\-@|]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}
export default csvCell
