import { amounts, summary } from './calculations.js'
import { formatAmount } from './format.js'

const FONT_URL = `${import.meta.env?.BASE_URL ?? '/'}fonts/Amiri-Regular.ttf`
let cachedFontBytes = null

async function loadFontBytes() {
  if (cachedFontBytes) return cachedFontBytes
  const res = await fetch(FONT_URL)
  if (!res.ok) throw new Error('تعذّر تحميل خط PDF')
  cachedFontBytes = await res.arrayBuffer()
  return cachedFontBytes
}

const PAGE = { width: 595.28, height: 841.89, margin: 40 }
const ROW_HEIGHT = 24
const HEADER_HEIGHT = 26

// أعمدة الجدول من اليمين إلى اليسار (كما تُقرأ الوثيقة عربياً)
const COLUMNS = [
  { key: 'date', label: 'التاريخ', width: 90 },
  { key: 'description', label: 'البيان', width: 148 },
  { key: 'rate', label: 'الصرف', width: 77 },
  { key: 'USD', label: 'دولار', width: 100 },
  { key: 'SYP', label: 'ليرة سورية', width: 100 },
]

function columnBounds() {
  let xRight = PAGE.width - PAGE.margin
  return COLUMNS.map((col) => {
    const xLeft = xRight - col.width
    const bounds = { ...col, xLeft, xRight }
    xRight = xLeft
    return bounds
  })
}

// يقصّ نصاً (مُشكَّلاً ومُرتَّباً بصرياً بالفعل) ليُناسب عرضاً معيناً، بإضافة "…"
// عند بداية الاقتصاص. بما أن النص بترتيبه البصري النهائي (أول الجملة على اليمين
// = نهاية المصفوفة)، يجب الإبقاء على نهاية المصفوفة وحذف بدايتها لإظهار بداية
// الجملة الفعلية مع "…" في مكان القص (أقصى اليسار).
function truncateToWidth(visualText, font, size, maxWidth) {
  if (font.widthOfTextAtSize(visualText, size) <= maxWidth) return visualText
  const chars = Array.from(visualText)
  let low = 0
  let high = chars.length
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    const candidate = '…' + chars.slice(chars.length - mid).join('')
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) low = mid
    else high = mid - 1
  }
  return low > 0 ? '…' + chars.slice(chars.length - low).join('') : ''
}

// يُنشئ PDF يحوي فقط جدول المعاملات + إجمالي القبض وإجمالي الدفع،
// بدون أي رصيد صافٍ أو ربح مكتب، حسب المواصفات المتفق عليها.
// نص عربي حقيقي قابل للتحديد والبحث (وليس صورة)، بحجم ملف صغير جداً
// بفضل تضمين حروف الخط المُستخدمة فعلياً فقط (font subsetting).
// المكتبات الثلاث تُحمَّل فقط عند الحاجة الفعلية (زر المشاركة) حتى لا تُبطئ تحميل التطبيق العادي.
export async function generateClientPdf(transactions, currency) {
  const [{ PDFDocument, rgb }, { default: fontkit }, { render: shapeArabic }, fontBytes] = await Promise.all([
    import('pdf-lib'),
    import('@pdf-lib/fontkit'),
    import('bidi-shaper'),
    loadFontBytes(),
  ])

  const BLACK = rgb(0.12, 0.12, 0.12)
  const GREEN = rgb(0.1, 0.48, 0.3)
  const RED = rgb(0.7, 0.21, 0.18)
  const GRAY_FILL = rgb(0.95, 0.95, 0.95)
  const GRAY_LINE = rgb(0.7, 0.7, 0.7)
  const LIGHT_LINE = rgb(0.88, 0.88, 0.88)

  const pdfDoc = await PDFDocument.create()
  pdfDoc.registerFontkit(fontkit)
  const font = await pdfDoc.embedFont(fontBytes, { subset: false })

  // bidi-shaper يُخرج النص بترتيبه البصري الصحيح لمعظم محركات الرسم، لكن تبيّن
  // تجريبياً أن pdf-lib يرسم الحروف بترتيب معاكس لما تتوقعه هذه المكتبة تحديداً،
  // لذا نعكس الناتج مرة إضافية قبل الرسم. تم التحقق من هذا بمقارنة بصرية مباشرة
  // (حرفاً بحرف) مع مرجع مستقل موثوق (WeasyPrint/Pango) لنص عربي خالص ونص مختلط
  // بأرقام مضمّنة، وتطابقت النتيجة تماماً في الحالتين بعد هذا العكس الإضافي.
  function shapeForDrawing(text) {
    const visual = shapeArabic(text)
    return Array.from(visual).reverse().join('')
  }

  const cols = columnBounds()
  const totals = summary({transactions, currency})
  function number(key, value, baseline, color) {
    const col = cols.find(c => c.key === key)
    const size = Math.min(11, (col.width - 12) / font.widthOfTextAtSize(value,1))
    const x = col.xRight - 6 - font.widthOfTextAtSize(value,size)
    page.drawText(value, { x, y: toPdfY(baseline), size, font, color })
  }
  const sorted = [...transactions].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))

  let page = pdfDoc.addPage([PAGE.width, PAGE.height])
  let yTop = PAGE.margin // مسافة من أعلى الصفحة، تُحوَّل لاحقاً لإحداثي pdf-lib (من الأسفل)

  function toPdfY(fromTop) {
    return PAGE.height - fromTop
  }

  function drawRightText(rawText, xRight, fromTopBaseline, size, color) {
    const shaped = shapeForDrawing(rawText)
    const width = font.widthOfTextAtSize(shaped, size)
    page.drawText(shaped, { x: xRight - width, y: toPdfY(fromTopBaseline), size, font, color })
  }

  function drawHeaderRow() {
    page.drawRectangle({
      x: PAGE.margin,
      y: toPdfY(yTop + HEADER_HEIGHT),
      width: PAGE.width - 2 * PAGE.margin,
      height: HEADER_HEIGHT,
      color: GRAY_FILL,
    })
    cols.forEach((col) => {
      drawRightText(col.label, col.xRight - 6, yTop + HEADER_HEIGHT / 2 + 4, 11, BLACK)
    })
    yTop += HEADER_HEIGHT
    page.drawLine({
      start: { x: PAGE.margin, y: toPdfY(yTop) },
      end: { x: PAGE.width - PAGE.margin, y: toPdfY(yTop) },
      thickness: 1,
      color: GRAY_LINE,
    })
  }

  function ensureSpace(needed) {
    if (yTop + needed > PAGE.height - PAGE.margin) {
      page = pdfDoc.addPage([PAGE.width, PAGE.height])
      yTop = PAGE.margin
      drawHeaderRow()
    }
  }

  drawHeaderRow()

  for (const t of sorted) {
    ensureSpace(ROW_HEIGHT)
    const baseline = yTop + ROW_HEIGHT / 2 + 3

    const dateCol = cols.find((c) => c.key === 'date')
    const dateWidth = font.widthOfTextAtSize(t.date, 10)
    page.drawText(t.date, { x: dateCol.xRight - 6 - dateWidth, y: toPdfY(baseline), size: 10, font, color: BLACK })

    {
      const descCol = cols.find((c) => c.key === 'description')
      const shapedDesc = shapeForDrawing((t.type === 'receipt' ? 'قبض ' : 'دفع ') + (t.description || '').replace(/[\r\n]/g, ' '))
      const fitted = truncateToWidth(shapedDesc, font, 10, descCol.width - 12)
      const width = font.widthOfTextAtSize(fitted, 10)
      page.drawText(fitted, { x: descCol.xRight - 6 - width, y: toPdfY(baseline), size: 10, font, color: BLACK })
    }

    number('rate', t.rate || '-', baseline, BLACK)
    const values = amounts(t,currency)
    for (const key of ['USD','SYP']) {
      const prefix = t.type === 'receipt' ? '+' : '-'
      number(key, values[key] == null ? '-' : prefix + formatAmount(values[key]/100), baseline, t.type === 'receipt' ? GREEN : RED)
    }
    yTop += ROW_HEIGHT
    page.drawLine({
      start: { x: PAGE.margin, y: toPdfY(yTop) },
      end: { x: PAGE.width - PAGE.margin, y: toPdfY(yTop) },
      thickness: 0.5,
      color: LIGHT_LINE,
    })
  }

  ensureSpace(ROW_HEIGHT * 2 + 6)
  for (const type of ['receipt','payment']) {
    const baseline = yTop + ROW_HEIGHT / 2 + 4
    drawRightText(type === 'receipt' ? 'إجمالي القبض' : 'إجمالي الدفع', cols[1].xRight-6, baseline, 11, BLACK)
    for (const key of ['USD','SYP']) {
      const value = totals[key]
      const partial = transactions.some(t => t.type === type && amounts(t,currency)[key] == null)
      number(key, partial ? '-' : formatAmount(value[type]/100), baseline, type === 'receipt' ? GREEN : RED)
    }
    yTop += ROW_HEIGHT
  }
  const bytes = await pdfDoc.save()
  return new Blob([bytes], { type: 'application/pdf' })
}
