import React, { useState, useMemo, useRef, useEffect } from 'react'
import { 
  BarChart3, 
  CreditCard, 
  Landmark, 
  Wallet, 
  TrendingDown, 
  Filter,
  List,
  Ban,
  Search,
  ArrowUp,
  ArrowDown,
  Download,
  Maximize2,
  Minimize2,
  Save,
  Trash2,
  RotateCcw,
  Share2,
} from 'lucide-react'
import { RAW_REAL_DATA } from './data/transactions.js'
import { getSpendExclusion } from './data/spendExclusions.js'

// Pre-process real data to match the component's required structure
const processedRealData = RAW_REAL_DATA.map((tx, idx) => {
  const d = new Date(tx.date)
  const spendExclusionReason = getSpendExclusion(tx)

  return {
    ...tx,
    id: `TX-${idx + 1}`,
    date: d,
    timestamp: d.getTime(),
    month: d.getMonth(),
    spendExclusionReason,
    isExcludedFromSpend: Boolean(spendExclusionReason),
  }
}).sort((a, b) => b.timestamp - a.timestamp)

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const TAB_BODY_HEIGHT_CLASS = 'h-[360px]'
const SECTION_EXPAND_MS = 640
const SECTION_EXPAND_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)'
const SECTION_EXPAND_INSET = 16
const SECTION_EXPAND_RADIUS = 16
const TOAST_MS = 2400
const SETTINGS_STORAGE_KEY = 'parents-2025.settings'
const PRESETS_STORAGE_KEY = 'parents-2025.presets'

const DEFAULT_TABLE_SORT = { key: 'date', dir: 'desc' }
const DEFAULT_SETTINGS = {
	selectedMonth: 'ALL',
	excludedIds: [],
	activeTab: 'chart',
	similarQuery: null,
	top10Mode: 'absolute',
	amountMin: 0,
	amountMax: null,
	selectedSource: 'ALL',
	descriptionFilter: '',
	tableSort: {
		transactions: { ...DEFAULT_TABLE_SORT },
		excluded: { ...DEFAULT_TABLE_SORT },
		similar: { ...DEFAULT_TABLE_SORT },
	},
}

const DEFAULT_PRESET_SETTINGS = {
	selectedMonth: 'ALL',
	amountMin: 0,
	amountMax: null,
	selectedSource: 'ALL',
	descriptionFilter: '',
	top10Mode: 'absolute',
	activeTab: 'chart',
	sectionExpanded: false,
}

function loadSettings() {
	try {
		const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
		if (!raw) return cloneDefaultSettings()

		const parsed = JSON.parse(raw)

		return {
			...DEFAULT_SETTINGS,
			...parsed,
			tableSort: {
				transactions: { ...DEFAULT_TABLE_SORT, ...(parsed.tableSort?.transactions || {}) },
				excluded: { ...DEFAULT_TABLE_SORT, ...(parsed.tableSort?.excluded || {}) },
				similar: { ...DEFAULT_TABLE_SORT, ...(parsed.tableSort?.similar || {}) },
			},
		}
	} catch {
		return cloneDefaultSettings()
	}
}

function cloneDefaultSettings() {
	return {
		...DEFAULT_SETTINGS,
		excludedIds: [],
		tableSort: {
			transactions: { ...DEFAULT_TABLE_SORT },
			excluded: { ...DEFAULT_TABLE_SORT },
			similar: { ...DEFAULT_TABLE_SORT },
		},
	}
}

function saveSettings(settings) {
	try {
		localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
	} catch {
		// Ignore quota / private-mode write failures.
	}
}

function loadPresets() {
	try {
		const raw = localStorage.getItem(PRESETS_STORAGE_KEY)
		if (!raw) return []

		const parsed = JSON.parse(raw)
		if (!Array.isArray(parsed)) return []

		return parsed
			.filter(preset => preset && typeof preset.id === 'string' && typeof preset.name === 'string')
			.map(preset => ({
				id: preset.id,
				name: preset.name,
				settings: normalizePresetSettings(preset.settings),
			}))
	} catch {
		return []
	}
}

function savePresets(presets) {
	try {
		localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(presets))
	} catch {
		// Ignore quota / private-mode write failures.
	}
}

function normalizePresetSettings(settings = {}) {
	return {
		...DEFAULT_PRESET_SETTINGS,
		...settings,
		descriptionFilter: typeof settings.descriptionFilter === 'string'
			? settings.descriptionFilter
			: '',
		sectionExpanded: Boolean(settings.sectionExpanded),
	}
}

function createPresetId() {
	if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()

	return `preset-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

const VALID_TABS = new Set(['chart', 'transactions', 'excluded', 'similar'])
const VALID_TOP10_MODES = new Set(['absolute', 'unique'])
const VALID_SORT_KEYS = new Set(['date', 'description', 'source', 'amount'])
const VALID_SORT_DIRS = new Set(['asc', 'desc'])
const QUERY_PARAM_KEYS = [
	'month',
	'min',
	'max',
	'source',
	'desc',
	'top10',
	'tab',
	'expanded',
	'similar',
	'excluded',
	'sortTx',
	'sortEx',
	'sortSim',
]

function parseSortParam(value) {
	if (!value) return null

	const [key, dir] = value.split(':')
	if (!VALID_SORT_KEYS.has(key) || !VALID_SORT_DIRS.has(dir)) return null

	return { key, dir }
}

function formatSortParam(sort) {
	if (!sort?.key || !sort?.dir) return null
	if (sort.key === DEFAULT_TABLE_SORT.key && sort.dir === DEFAULT_TABLE_SORT.dir) return null

	return `${sort.key}:${sort.dir}`
}

function parseQuerySettings(search = window.location.search) {
	const params = new URLSearchParams(search)
	const hasQuerySettings = QUERY_PARAM_KEYS.some(key => params.has(key))
	if (!hasQuerySettings) return null

	const settings = {}

	if (params.has('month')) {
		const month = params.get('month')

		if (month === 'ALL') settings.selectedMonth = 'ALL'
		else if (/^\d+$/.test(month)) {
			const index = parseInt(month, 10)
			if (index >= 0 && index <= 11) settings.selectedMonth = String(index)
		}
	}

	if (params.has('min')) {
		const min = Number(params.get('min'))
		if (Number.isFinite(min)) settings.amountMin = min
	}

	if (params.has('max')) {
		const max = Number(params.get('max'))
		if (Number.isFinite(max)) settings.amountMax = max
	}

	if (params.has('source')) {
		const source = params.get('source')
		if (source) settings.selectedSource = source
	}

	if (params.has('desc')) settings.descriptionFilter = params.get('desc') || ''

	if (params.has('top10')) {
		const top10Mode = params.get('top10')
		if (VALID_TOP10_MODES.has(top10Mode)) settings.top10Mode = top10Mode
	}

	if (params.has('tab')) {
		const activeTab = params.get('tab')
		if (VALID_TABS.has(activeTab)) settings.activeTab = activeTab
	}

	if (params.has('expanded')) settings.sectionExpanded = params.get('expanded') === '1'

	if (params.has('similar')) {
		const similarQuery = params.get('similar')
		settings.similarQuery = similarQuery || null
	}

	if (params.has('excluded')) {
		const raw = params.get('excluded') || ''
		settings.excludedIds = raw
			.split(',')
			.map(id => id.trim())
			.filter(Boolean)
	}

	const sortTx = parseSortParam(params.get('sortTx'))
	const sortEx = parseSortParam(params.get('sortEx'))
	const sortSim = parseSortParam(params.get('sortSim'))

	if (sortTx || sortEx || sortSim) {
		settings.tableSort = {
			...(sortTx ? { transactions: sortTx } : {}),
			...(sortEx ? { excluded: sortEx } : {}),
			...(sortSim ? { similar: sortSim } : {}),
		}
	}

	return settings
}

function buildQueryString(settings, amountBounds) {
	const params = new URLSearchParams()
	const defaults = cloneDefaultSettings()

	if (settings.selectedMonth !== defaults.selectedMonth)
		params.set('month', settings.selectedMonth)

	if (typeof settings.amountMin === 'number' && settings.amountMin !== defaults.amountMin)
		params.set('min', String(settings.amountMin))

	if (
		typeof settings.amountMax === 'number'
		&& settings.amountMax !== amountBounds.max
	)
		params.set('max', String(settings.amountMax))

	if (settings.selectedSource !== defaults.selectedSource)
		params.set('source', settings.selectedSource)

	if (settings.descriptionFilter)
		params.set('desc', settings.descriptionFilter)

	if (settings.top10Mode !== defaults.top10Mode)
		params.set('top10', settings.top10Mode)

	if (settings.activeTab !== defaults.activeTab)
		params.set('tab', settings.activeTab)

	if (settings.sectionExpanded) params.set('expanded', '1')

	if (settings.similarQuery) params.set('similar', settings.similarQuery)

	if (settings.excludedIds?.length)
		params.set('excluded', settings.excludedIds.join(','))

	const sortTx = formatSortParam(settings.tableSort?.transactions)
	const sortEx = formatSortParam(settings.tableSort?.excluded)
	const sortSim = formatSortParam(settings.tableSort?.similar)

	if (sortTx) params.set('sortTx', sortTx)
	if (sortEx) params.set('sortEx', sortEx)
	if (sortSim) params.set('sortSim', sortSim)

	return params.toString()
}

function replaceUrlQuery(queryString) {
	const nextUrl = queryString
		? `${window.location.pathname}?${queryString}${window.location.hash}`
		: `${window.location.pathname}${window.location.hash}`
	const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`

	if (nextUrl === currentUrl) return

	window.history.replaceState(null, '', nextUrl)
}

function resolveInitialSettings() {
	const stored = loadSettings()
	const fromQuery = parseQuerySettings()

	if (!fromQuery) return { ...stored, sectionExpanded: false }

	return {
		...stored,
		...fromQuery,
		excludedIds: fromQuery.excludedIds ?? stored.excludedIds,
		tableSort: {
			transactions: {
				...DEFAULT_TABLE_SORT,
				...stored.tableSort?.transactions,
				...fromQuery.tableSort?.transactions,
			},
			excluded: {
				...DEFAULT_TABLE_SORT,
				...stored.tableSort?.excluded,
				...fromQuery.tableSort?.excluded,
			},
			similar: {
				...DEFAULT_TABLE_SORT,
				...stored.tableSort?.similar,
				...fromQuery.tableSort?.similar,
			},
		},
		sectionExpanded: Boolean(fromQuery.sectionExpanded),
	}
}

const TABLE_COLUMNS = [
	{ key: 'date', label: 'Date', align: 'left' },
	{ key: 'description', label: 'Description', align: 'left' },
	{ key: 'source', label: 'Source', align: 'left' },
	{ key: 'amount', label: 'Amount', align: 'right' },
]

function formatCurrency(val) {
	return new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'ILS', maximumFractionDigits: 0 }).format(val)
}

function escapeCsvValue(value) {
	const text = String(value ?? '')

	if (!/[",\n\r]/.test(text)) return text

	return `"${text.replace(/"/g, '""')}"`
}

function buildTransactionsCsv(transactions) {
	const header = ['Date', 'Description', 'Source', 'Amount']
	const rows = transactions.map(tx => [
		tx.date.toISOString().slice(0, 10),
		tx.description,
		tx.source,
		tx.amount,
	].map(escapeCsvValue).join(','))

	return [header.join(','), ...rows].join('\n')
}

function downloadCsv(filename, csvText) {
	const blob = new Blob([`\uFEFF${csvText}`], { type: 'text/csv;charset=utf-8;' })
	const url = URL.createObjectURL(blob)
	const link = document.createElement('a')

	link.href = url
	link.download = filename
	link.click()
	URL.revokeObjectURL(url)
}

function formatSourceLabel(source) {
	if (source.startsWith('Bank')) return 'Bank'

	const ccMatch = source.match(/CC\s+(\d+)/)
	if (ccMatch) return ccMatch[1]

	return source
}

function normalizeDescription(text) {
	return String(text)
		.toLowerCase()
		.replace(/["״]/g, '')
		.replace(/\s+/g, ' ')
		.trim()
}

function descriptionsAreSimilar(a, b) {
	const left = normalizeDescription(a)
	const right = normalizeDescription(b)

	if (!left || !right) return false

	return left === right
}

function compareTransactions(a, b, sortKey, sortDir) {
	const dir = sortDir === 'asc' ? 1 : -1

	if (sortKey === 'date') return (a.timestamp - b.timestamp) * dir
	if (sortKey === 'amount') return (a.amount - b.amount) * dir

	const aVal = sortKey === 'source' ? formatSourceLabel(a.source) : a[sortKey]
	const bVal = sortKey === 'source' ? formatSourceLabel(b.source) : b[sortKey]

	return String(aVal).localeCompare(String(bVal), undefined, { sensitivity: 'base', numeric: true }) * dir
}

function buildSectionFloatStyle(rect, { animate }) {
	const transition = animate
		? ['top', 'left', 'width', 'height', 'border-radius']
			.map(prop => `${prop} ${SECTION_EXPAND_MS}ms ${SECTION_EXPAND_EASING}`)
			.join(', ')
		: 'none'

	return {
		position: 'fixed',
		top: rect.top,
		left: rect.left,
		width: rect.width,
		height: rect.height,
		zIndex: 60,
		borderRadius: rect.borderRadius,
		transition,
	}
}

function getViewportRect() {
	const inset = SECTION_EXPAND_INSET

	return {
		top: inset,
		left: inset,
		width: window.innerWidth - inset * 2,
		height: window.innerHeight - inset * 2,
		borderRadius: SECTION_EXPAND_RADIUS,
	}
}

function getCollapsedFloatRect(element) {
	const rect = element.getBoundingClientRect()

	return {
		top: rect.top,
		left: rect.left,
		width: rect.width,
		height: rect.height,
		borderRadius: SECTION_EXPAND_RADIUS,
	}
}

function getAmountBounds(transactions) {
	let min = Infinity
	let max = -Infinity

	for (const tx of transactions) {
		if (tx.amount < min) min = tx.amount
		if (tx.amount > max) max = tx.amount
	}

	return { min: Math.floor(min), max: Math.ceil(max) }
}

function isInAmountRange(tx, min, max) {
	return tx.amount >= min && tx.amount <= max
}

function matchesSectionFilters(tx, { amountMin, amountMax, selectedSource, descriptionFilter }) {
	if (!isInAmountRange(tx, amountMin, amountMax)) return false
	if (selectedSource !== 'ALL' && tx.source !== selectedSource) return false

	const needle = descriptionFilter?.trim().toLowerCase()
	if (needle && !tx.description.toLowerCase().includes(needle)) return false

	return true
}

function parseAmountInput(text) {
	const cleaned = String(text).replace(/[^\d.-]/g, '')
	if (!cleaned) return null

	const num = Number(cleaned)

	return Number.isFinite(num) ? num : null
}

function EditableAmountLabel({ value, onCommit, align = 'left', title }) {
	const [editing, setEditing] = useState(false)
	const [draft, setDraft] = useState('')
	const inputRef = useRef(null)
	const alignClass = align === 'right' ? 'text-right' : 'text-left'

	function startEditing() {
		setDraft(String(Math.round(value)))
		setEditing(true)
	}

	function cancelEditing() {
		setEditing(false)
	}

	function commitEditing() {
		setEditing(false)

		const parsed = parseAmountInput(draft)
		if (parsed == null) return

		onCommit(parsed)
	}

	function handleKeyDown(event) {
		if (event.key === 'Enter') {
			event.preventDefault()
			commitEditing()
		}

		if (event.key === 'Escape') cancelEditing()
	}

	useEffect(() => {
		if (!editing) return

		inputRef.current?.focus()
		inputRef.current?.select()
	}, [editing])

	if (editing) {
		return (
			<input
				ref={inputRef}
				type="text"
				inputMode="numeric"
				value={draft}
				onChange={event => setDraft(event.target.value)}
				onBlur={commitEditing}
				onKeyDown={handleKeyDown}
				aria-label={title}
				className={`text-[10px] sm:text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap w-[5.5rem] bg-white border border-blue-400 rounded px-1 py-0 outline-none focus:ring-1 focus:ring-blue-400 ${alignClass}`}
			/>
		)
	}

	return (
		<button
			type="button"
			onClick={startEditing}
			title={title}
			className={`text-[10px] sm:text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap min-w-[3rem] ${alignClass} hover:text-blue-600 hover:underline cursor-text bg-transparent border-0 p-0`}
		>
			{formatCurrency(value)}
		</button>
	)
}

function AmountRangeTrack({ min, max, valueMin, valueMax, onMinChange, onMaxChange, onMinReset, onMaxReset }) {
	const span = max - min || 1
	const leftPct = ((valueMin - min) / span) * 100
	const rightPct = ((valueMax - min) / span) * 100
	const minThumbZ = valueMin > max - span * 0.1 ? 5 : 3

	function handleDoubleClick(event) {
		const rect = event.currentTarget.getBoundingClientRect()
		const clickValue = min + ((event.clientX - rect.left) / rect.width) * span
		const closerToMin = Math.abs(clickValue - valueMin) <= Math.abs(clickValue - valueMax)

		if (closerToMin) onMinReset()
		else onMaxReset()
	}

	return (
		<div className="relative w-20 sm:w-28 h-6" onDoubleClick={handleDoubleClick} title="Double-click a thumb to reset">
			<div className="absolute top-1/2 left-0 right-0 h-1.5 -translate-y-1/2 rounded-full bg-slate-200" />
			<div
				className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-blue-500"
				style={{ left: `${leftPct}%`, right: `${100 - rightPct}%` }}
			/>
			<input
				type="range"
				min={min}
				max={max}
				step={1}
				value={valueMin}
				onChange={onMinChange}
				aria-label="Minimum amount"
				className="amount-range-thumb absolute inset-0 w-full appearance-none bg-transparent"
				style={{ zIndex: minThumbZ }}
			/>
			<input
				type="range"
				min={min}
				max={max}
				step={1}
				value={valueMax}
				onChange={onMaxChange}
				aria-label="Maximum amount"
				className="amount-range-thumb absolute inset-0 w-full appearance-none bg-transparent"
				style={{ zIndex: 4 }}
			/>
		</div>
	)
}

function AmountRangeSlider({ min, max, valueMin, valueMax, onChange }) {
	const defaultMin = 0

	function handleMinChange(event) {
		const next = Math.min(Number(event.target.value), valueMax)
		onChange({ min: next, max: valueMax })
	}

	function handleMaxChange(event) {
		const next = Math.max(Number(event.target.value), valueMin)
		onChange({ min: valueMin, max: next })
	}

	function handleMinReset() {
		onChange({ min: Math.min(defaultMin, valueMax), max: valueMax })
	}

	function handleMaxReset() {
		onChange({ min: valueMin, max: Math.max(max, valueMin) })
	}

	function handleMinCommit(next) {
		const clamped = Math.min(Math.max(Math.round(next), min), valueMax)
		onChange({ min: clamped, max: valueMax })
	}

	function handleMaxCommit(next) {
		const clamped = Math.max(Math.min(Math.round(next), max), valueMin)
		onChange({ min: valueMin, max: clamped })
	}

	return (
		<div className="flex items-center gap-1.5 shrink-0">
			<EditableAmountLabel
				value={valueMin}
				onCommit={handleMinCommit}
				align="right"
				title="Click to set minimum amount"
			/>
			<AmountRangeTrack
				min={min}
				max={max}
				valueMin={valueMin}
				valueMax={valueMax}
				onMinChange={handleMinChange}
				onMaxChange={handleMaxChange}
				onMinReset={handleMinReset}
				onMaxReset={handleMaxReset}
			/>
			<EditableAmountLabel
				value={valueMax}
				onCommit={handleMaxCommit}
				align="left"
				title="Click to set maximum amount"
			/>
		</div>
	)
}

function InclusionCheckbox({ checked, onChange, title }) {
	return (
		<label className="relative flex items-center cursor-pointer shrink-0" title={title}>
			<input
				type="checkbox"
				className="peer sr-only"
				checked={checked}
				onChange={onChange}
			/>
			<div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${
				checked ? 'bg-indigo-500 border-indigo-500' : 'border-slate-300 bg-white hover:border-indigo-400'
			}`}>
				{checked && (
					<svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
						<path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
					</svg>
				)}
			</div>
		</label>
	)
}

function TransactionsTable({
	transactions,
	excludedIds,
	onToggle,
	onToggleAll,
	emptyMessage,
	dimExcluded = true,
	onDescriptionClick,
	sortKey = 'date',
	sortDir = 'desc',
	onSortChange,
}) {
	const sortedTransactions = useMemo(() => {
		return [...transactions].sort((a, b) => compareTransactions(a, b, sortKey, sortDir))
	}, [transactions, sortKey, sortDir])

	const isAllIncluded = transactions.length > 0 && transactions.every(tx => !excludedIds.has(tx.id))

	const includedTransactions = useMemo(() => {
		if (!dimExcluded) return transactions
		return transactions.filter(tx => !excludedIds.has(tx.id))
	}, [transactions, excludedIds, dimExcluded])

	const tableTotal = useMemo(() => {
		return includedTransactions.reduce((sum, tx) => sum + tx.amount, 0)
	}, [includedTransactions])

	function handleSort(key) {
		if (!onSortChange) return

		if (sortKey === key) {
			onSortChange(key, sortDir === 'asc' ? 'desc' : 'asc')
			return
		}

		onSortChange(key, key === 'amount' || key === 'date' ? 'desc' : 'asc')
	}

	function handleToggleAll() {
		onToggleAll?.(transactions.map(tx => tx.id), isAllIncluded)
	}

	if (transactions.length === 0) {
		return (
			<div className="flex flex-col items-center justify-center h-full py-16 text-slate-400">
				<p>{emptyMessage || 'No transactions found for this timeframe.'}</p>
			</div>
		)
	}

	return (
		<div className="h-full flex flex-col min-h-0">
			<div className="flex-1 min-h-0 overflow-auto">
				<table className="w-full text-sm">
					<thead>
						<tr className="border-b border-slate-200">
							<th className="w-12 px-3 py-3 sticky top-0 z-10 bg-slate-50">
								<InclusionCheckbox
									checked={isAllIncluded}
									onChange={handleToggleAll}
									title={isAllIncluded ? 'Exclude all visible' : 'Include all visible'}
								/>
							</th>
							{TABLE_COLUMNS.map(col => {
								const isActive = sortKey === col.key
								const SortIcon = sortDir === 'asc' ? ArrowUp : ArrowDown

								return (
									<th
										key={col.key}
										className={`px-3 py-3 font-semibold text-slate-600 select-none cursor-pointer hover:text-slate-900 sticky top-0 z-10 bg-slate-50 ${
											col.align === 'right' ? 'text-right' : 'text-left'
										}`}
										onClick={() => handleSort(col.key)}
									>
										<span className={`inline-flex items-center gap-1.5 ${col.align === 'right' ? 'flex-row-reverse' : ''}`}>
											{col.label}
											{isActive
												? <SortIcon className="w-3.5 h-3.5 text-indigo-500" />
												: <span className="w-3.5 h-3.5" />
											}
										</span>
									</th>
								)
							})}
						</tr>
					</thead>
					<tbody>
						{sortedTransactions.map(tx => {
							const isExcluded = excludedIds.has(tx.id)
							const showAsExcluded = dimExcluded && isExcluded

							return (
								<tr
									key={tx.id}
									className={`border-b border-slate-100 transition-colors ${
										showAsExcluded
											? 'bg-slate-50 opacity-60'
											: 'hover:bg-slate-50/80'
									}`}
								>
									<td className="px-3 py-2.5">
										<InclusionCheckbox
											checked={!isExcluded}
											onChange={() => onToggle(tx.id)}
											title={isExcluded ? 'Include in metrics' : 'Exclude from metrics'}
										/>
									</td>
									<td className={`px-3 py-2.5 whitespace-nowrap ${showAsExcluded ? 'text-slate-400 line-through' : 'text-slate-600'}`}>
										{tx.date.toLocaleDateString('en-GB')}
									</td>
									<td className={`px-3 py-2.5 ${showAsExcluded ? 'text-slate-400 line-through' : 'text-slate-800'}`}>
										{onDescriptionClick ? (
											<button
												type="button"
												onClick={() => onDescriptionClick(tx)}
												title="Find similar descriptions"
												className={`text-left bg-transparent border-0 p-0 cursor-pointer hover:text-indigo-600 hover:underline ${
													showAsExcluded ? 'text-slate-400 line-through' : 'text-slate-800'
												}`}
											>
												{tx.description}
											</button>
										) : (
											tx.description
										)}
									</td>
									<td className="px-3 py-2.5">
										<span className="bg-slate-100 px-1.5 py-0.5 rounded text-xs text-slate-500">
											{formatSourceLabel(tx.source)}
										</span>
									</td>
									<td className={`px-3 py-2.5 text-right font-semibold whitespace-nowrap ${showAsExcluded ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
										{formatCurrency(tx.amount)}
									</td>
								</tr>
							)
						})}
					</tbody>
				</table>
			</div>

			<div className="shrink-0 border-t border-slate-200 bg-slate-50 px-3 py-2.5 flex items-center justify-between text-sm">
				<span className="font-semibold text-slate-600">
					Total
					<span className="ml-2 font-normal text-slate-400">
						({includedTransactions.length}
						{dimExcluded && includedTransactions.length !== transactions.length
							? ` of ${transactions.length}`
							: ''}
						{' '}
						{includedTransactions.length === 1 ? 'transaction' : 'transactions'})
					</span>
				</span>
				<span className="font-bold text-slate-900 whitespace-nowrap">
					{formatCurrency(tableTotal)}
				</span>
			</div>
		</div>
	)
}

function Top10Card({ item, isExcluded, onToggle, formatCurrency, formatSourceLabel, onDescriptionClick }) {
  const [showTooltip, setShowTooltip] = useState(false)
  const [tooltipOpaque, setTooltipOpaque] = useState(false)
  const descriptionRef = useRef(null)
  const hoverTimeoutRef = useRef(null)

  useEffect(() => () => clearTimeout(hoverTimeoutRef.current), [])

  function clearTooltip() {
    clearTimeout(hoverTimeoutRef.current)
    setTooltipOpaque(false)
    setShowTooltip(false)
  }

  function handleMouseEnter() {
    const el = descriptionRef.current
    if (!el || el.scrollWidth <= el.clientWidth) return

    hoverTimeoutRef.current = setTimeout(() => {
      setShowTooltip(true)
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setTooltipOpaque(true))
      })
    }, 400)
  }

  function handleMouseLeave() {
    clearTooltip()
  }

  function handleDescriptionClick(e) {
    e.stopPropagation()
    clearTooltip()
    onDescriptionClick?.(item)
  }

  const dateLabel = item.count > 1
    ? `${item.count} payments`
    : item.date.toLocaleDateString('en-GB')

  return (
    <div
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`relative grid grid-cols-[auto_1fr_auto] grid-rows-[auto_auto] gap-x-3 gap-y-0.5 items-center p-3 rounded-xl border transition-all ${
        isExcluded
          ? 'border-slate-200 bg-slate-50 opacity-60 grayscale'
          : 'border-slate-100 bg-white shadow-sm hover:border-indigo-200 hover:shadow-md'
      }`}
    >
      {showTooltip && (
        <div className={`absolute left-3 right-3 bottom-full mb-2 z-30 bg-slate-800 text-white text-xs py-2 px-3 rounded shadow-lg pointer-events-none transition-opacity duration-500 ease-out ${tooltipOpaque ? 'opacity-100' : 'opacity-0'}`}>
          {item.description}
        </div>
      )}

      <label className="relative flex items-center cursor-pointer shrink-0 row-start-1 col-start-1 self-center">
        <input
          type="checkbox"
          className="peer sr-only"
          checked={!isExcluded}
          onChange={onToggle}
        />
        <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${
          !isExcluded ? 'bg-indigo-500 border-indigo-500' : 'border-slate-300 bg-white peer-hover:border-indigo-400'
        }`}>
          {!isExcluded && (
            <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          )}
        </div>
      </label>

      <button
        type="button"
        ref={descriptionRef}
        onClick={handleDescriptionClick}
        title="Find similar descriptions"
        className={`row-start-1 col-start-2 font-semibold truncate min-w-0 text-left bg-transparent border-0 p-0 cursor-pointer hover:text-indigo-600 hover:underline ${isExcluded ? 'text-slate-500 line-through' : 'text-slate-800'}`}
      >
        {item.description}
      </button>

      <span className={`row-start-1 col-start-3 font-bold whitespace-nowrap text-right ${isExcluded ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
        {formatCurrency(item.amount)}
      </span>

      <div className="row-start-2 col-start-2 col-span-2 flex items-center gap-2 text-xs text-slate-400 min-w-0">
        <span className="bg-slate-100 px-1.5 py-0.5 rounded shrink-0">{formatSourceLabel(item.source)}</span>
        <span className="truncate">{dateLabel}</span>
      </div>
    </div>
  )
}

function buildAbsoluteTop10(transactions) {
	return [...transactions]
		.sort((a, b) => b.amount - a.amount)
		.slice(0, 10)
		.map(tx => ({
			id: tx.id,
			description: tx.description,
			amount: tx.amount,
			source: tx.source,
			date: tx.date,
			ids: [tx.id],
			count: 1,
		}))
}

function buildUniqueTop10(transactions) {
	const byDescription = new Map()

	transactions.forEach(tx => {
		const existing = byDescription.get(tx.description)

		if (!existing) {
			byDescription.set(tx.description, {
				id: `unique:${tx.description}`,
				description: tx.description,
				amount: tx.amount,
				source: tx.source,
				date: tx.date,
				timestamp: tx.timestamp,
				ids: [tx.id],
				count: 1,
			})
			return
		}

		existing.amount += tx.amount
		existing.ids.push(tx.id)
		existing.count += 1

		if (tx.timestamp > existing.timestamp) {
			existing.date = tx.date
			existing.timestamp = tx.timestamp
			existing.source = tx.source
		}
	})

	return [...byDescription.values()]
		.sort((a, b) => b.amount - a.amount)
		.slice(0, 10)
}

export default function App() {
  const initialSettings = useRef(resolveInitialSettings()).current
  const skipNextUrlSyncRef = useRef(false)
  const bootSectionExpandedRef = useRef(Boolean(initialSettings.sectionExpanded))

  // State
  const [selectedMonth, setSelectedMonth] = useState(initialSettings.selectedMonth)
  const [excludedIds, setExcludedIds] = useState(() => new Set(initialSettings.excludedIds))
  const [activeTab, setActiveTab] = useState(initialSettings.activeTab)
  const [similarQuery, setSimilarQuery] = useState(initialSettings.similarQuery)
  const [top10Mode, setTop10Mode] = useState(initialSettings.top10Mode)
  const [tableSort, setTableSort] = useState(initialSettings.tableSort)
  const [expandPhase, setExpandPhase] = useState('collapsed') // collapsed | animating-in | expanded | animating-out
  const [floatStyle, setFloatStyle] = useState(null)
  const sectionRef = useRef(null)
  const placeholderRef = useRef(null)
  const collapsedRectRef = useRef(null)
  const expandTimeoutRef = useRef(null)

  // 1. Data Consolidation & Double-Counting Prevention
  // Filter out CC bill duplicates and non-spend technical allocations.
  const consolidatedTransactions = useMemo(() => {
    return processedRealData.filter(tx => !tx.isCcPayment && !tx.isExcludedFromSpend)
  }, [])

  const amountBounds = useMemo(
    () => getAmountBounds(consolidatedTransactions),
    [consolidatedTransactions],
  )

  const [amountMin, setAmountMin] = useState(() => {
    const saved = initialSettings.amountMin
    if (typeof saved !== 'number') return 0
    return Math.min(Math.max(saved, amountBounds.min), amountBounds.max)
  })

  const [amountMax, setAmountMax] = useState(() => {
    const saved = initialSettings.amountMax
    if (typeof saved !== 'number') return amountBounds.max
    return Math.min(Math.max(saved, amountBounds.min), amountBounds.max)
  })

  const [selectedSource, setSelectedSource] = useState(initialSettings.selectedSource)
  const [descriptionFilter, setDescriptionFilter] = useState(initialSettings.descriptionFilter || '')
  const [presets, setPresets] = useState(() => loadPresets())
  const [selectedPresetId, setSelectedPresetId] = useState('')
  const [shareToastVisible, setShareToastVisible] = useState(false)
  const expandPhaseRef = useRef(expandPhase)
  const shareToastTimeoutRef = useRef(null)

  expandPhaseRef.current = expandPhase

  function clearShareToastTimeout() {
    clearTimeout(shareToastTimeoutRef.current)
    shareToastTimeoutRef.current = null
  }

  function showShareToast() {
    clearShareToastTimeout()
    setShareToastVisible(true)
    shareToastTimeoutRef.current = setTimeout(() => {
      setShareToastVisible(false)
      shareToastTimeoutRef.current = null
    }, TOAST_MS)
  }

  function buildShareUrl() {
    const sectionExpanded = expandPhase === 'expanded' || expandPhase === 'animating-in'
    const queryString = buildQueryString({
      selectedMonth,
      amountMin,
      amountMax,
      selectedSource,
      descriptionFilter,
      top10Mode,
      activeTab,
      sectionExpanded,
      similarQuery,
      excludedIds: [...excludedIds],
      tableSort,
    }, amountBounds)

    const path = `${window.location.origin}${window.location.pathname}`

    return queryString ? `${path}?${queryString}` : path
  }

  async function handleShareLink() {
    const url = buildShareUrl()

    try {
      await navigator.clipboard.writeText(url)
      showShareToast()
    } catch {
      window.prompt('Copy this link:', url)
    }
  }

  function clampAmount(value, fallback) {
    if (typeof value !== 'number') return fallback

    return Math.min(Math.max(value, amountBounds.min), amountBounds.max)
  }

  function applyLinkableSettings(settings, { syncUrl = true } = {}) {
    if (!syncUrl) skipNextUrlSyncRef.current = true

    if (settings.selectedMonth != null) setSelectedMonth(settings.selectedMonth)
    if (settings.amountMin != null || settings.amountMax != null) {
      if (settings.amountMin != null) setAmountMin(clampAmount(settings.amountMin, amountBounds.min))
      if (settings.amountMax != null) setAmountMax(clampAmount(settings.amountMax, amountBounds.max))
    }
    if (settings.selectedSource != null) setSelectedSource(settings.selectedSource)
    if ('descriptionFilter' in settings) setDescriptionFilter(settings.descriptionFilter || '')
    if (settings.top10Mode != null) setTop10Mode(settings.top10Mode)
    if (settings.activeTab != null) setActiveTab(settings.activeTab)
    if ('similarQuery' in settings) setSimilarQuery(settings.similarQuery)
    if (settings.excludedIds) setExcludedIds(new Set(settings.excludedIds))
    if (settings.tableSort) {
      setTableSort(prev => ({
        transactions: { ...DEFAULT_TABLE_SORT, ...prev.transactions, ...settings.tableSort.transactions },
        excluded: { ...DEFAULT_TABLE_SORT, ...prev.excluded, ...settings.tableSort.excluded },
        similar: { ...DEFAULT_TABLE_SORT, ...prev.similar, ...settings.tableSort.similar },
      }))
    }
    if ('sectionExpanded' in settings) applySectionExpanded(Boolean(settings.sectionExpanded))
  }

  function handleAmountRangeChange({ min, max }) {
    setAmountMin(min)
    setAmountMax(max)
  }

  function handleTableSortChange(tableKey, key, dir) {
    setTableSort(prev => ({
      ...prev,
      [tableKey]: { key, dir },
    }))
  }

  function capturePresetSettings() {
    const sectionExpanded = expandPhase === 'expanded' || expandPhase === 'animating-in'

    return normalizePresetSettings({
      selectedMonth,
      amountMin,
      amountMax,
      selectedSource,
      descriptionFilter,
      top10Mode,
      activeTab,
      sectionExpanded,
    })
  }

  function applySectionExpanded(wantExpanded) {
    requestAnimationFrame(() => {
      const currentlyExpanded = expandPhaseRef.current === 'expanded'
        || expandPhaseRef.current === 'animating-in'

      if (wantExpanded === currentlyExpanded) return
      if (wantExpanded) expandSection()
      else collapseSection()
    })
  }

  function applyPresetSettings(settings) {
    const next = normalizePresetSettings(settings)

    applyLinkableSettings({
      selectedMonth: next.selectedMonth,
      amountMin: typeof next.amountMin === 'number' ? next.amountMin : amountBounds.min,
      amountMax: typeof next.amountMax === 'number' ? next.amountMax : amountBounds.max,
      selectedSource: next.selectedSource,
      descriptionFilter: next.descriptionFilter,
      top10Mode: next.top10Mode,
      activeTab: next.activeTab,
      sectionExpanded: next.sectionExpanded,
    })
  }

  function handlePresetSelect(event) {
    const presetId = event.target.value

    setSelectedPresetId(presetId)
    if (!presetId) return

    const preset = presets.find(item => item.id === presetId)
    if (!preset) return

    applyPresetSettings(preset.settings)
  }

  function handleSavePreset() {
    const name = window.prompt('Preset name:')
    if (name === null) return

    const trimmedName = name.trim()
    if (!trimmedName) return

    const settings = capturePresetSettings()
    const existing = presets.find(preset => preset.name.toLowerCase() === trimmedName.toLowerCase())

    if (existing) {
      const overwrite = window.confirm(
        `A preset named "${existing.name}" already exists. Overwrite it?`,
      )
      if (!overwrite) return

      const nextPresets = presets.map(preset =>
        preset.id === existing.id
          ? { ...preset, name: trimmedName, settings }
          : preset,
      )

      setPresets(nextPresets)
      setSelectedPresetId(existing.id)
      savePresets(nextPresets)
      return
    }

    const nextPreset = { id: createPresetId(), name: trimmedName, settings }
    const nextPresets = [...presets, nextPreset]

    setPresets(nextPresets)
    setSelectedPresetId(nextPreset.id)
    savePresets(nextPresets)
  }

  function handleDeletePreset() {
    if (!selectedPresetId) return

    const preset = presets.find(item => item.id === selectedPresetId)
    if (!preset) return

    const confirmed = window.confirm(`Delete preset "${preset.name}"?`)
    if (!confirmed) return

    const nextPresets = presets.filter(item => item.id !== selectedPresetId)

    setPresets(nextPresets)
    setSelectedPresetId('')
    savePresets(nextPresets)
  }

  function handleResetSettings() {
    const confirmed = window.confirm('Reset all filters, sorting, and view settings to defaults?')
    if (!confirmed) return

    const defaults = cloneDefaultSettings()
    const nextAmountMin = Math.min(Math.max(0, amountBounds.min), amountBounds.max)

    setSelectedMonth(defaults.selectedMonth)
    setExcludedIds(new Set())
    setActiveTab(defaults.activeTab)
    setSimilarQuery(defaults.similarQuery)
    setTop10Mode(defaults.top10Mode)
    setTableSort(defaults.tableSort)
    setAmountMin(nextAmountMin)
    setAmountMax(amountBounds.max)
    setSelectedSource(defaults.selectedSource)
    setDescriptionFilter(defaults.descriptionFilter)
    setSelectedPresetId('')
    applySectionExpanded(false)
  }

  useEffect(() => {
    saveSettings({
      selectedMonth,
      excludedIds: [...excludedIds],
      activeTab,
      similarQuery,
      top10Mode,
      amountMin,
      amountMax,
      selectedSource,
      descriptionFilter,
      tableSort,
    })
  }, [
    selectedMonth,
    excludedIds,
    activeTab,
    similarQuery,
    top10Mode,
    amountMin,
    amountMax,
    selectedSource,
    descriptionFilter,
    tableSort,
  ])

  useEffect(() => {
    if (skipNextUrlSyncRef.current) {
      skipNextUrlSyncRef.current = false
      return
    }

    const sectionExpanded = expandPhase === 'expanded' || expandPhase === 'animating-in'
    const queryString = buildQueryString({
      selectedMonth,
      amountMin,
      amountMax,
      selectedSource,
      descriptionFilter,
      top10Mode,
      activeTab,
      sectionExpanded,
      similarQuery,
      excludedIds: [...excludedIds],
      tableSort,
    }, amountBounds)

    replaceUrlQuery(queryString)
  }, [
    selectedMonth,
    amountMin,
    amountMax,
    selectedSource,
    descriptionFilter,
    top10Mode,
    activeTab,
    expandPhase,
    similarQuery,
    excludedIds,
    tableSort,
    amountBounds,
  ])

  useEffect(() => {
    function handlePopState() {
      const fromQuery = parseQuerySettings()
      const defaults = cloneDefaultSettings()

      applyLinkableSettings({
        selectedMonth: fromQuery?.selectedMonth ?? defaults.selectedMonth,
        amountMin: fromQuery?.amountMin ?? defaults.amountMin,
        amountMax: fromQuery?.amountMax ?? amountBounds.max,
        selectedSource: fromQuery?.selectedSource ?? defaults.selectedSource,
        descriptionFilter: fromQuery && 'descriptionFilter' in fromQuery
          ? fromQuery.descriptionFilter
          : defaults.descriptionFilter,
        top10Mode: fromQuery?.top10Mode ?? defaults.top10Mode,
        activeTab: fromQuery?.activeTab ?? defaults.activeTab,
        similarQuery: fromQuery && 'similarQuery' in fromQuery
          ? fromQuery.similarQuery
          : defaults.similarQuery,
        excludedIds: fromQuery?.excludedIds ?? [],
        tableSort: {
          transactions: {
            ...DEFAULT_TABLE_SORT,
            ...fromQuery?.tableSort?.transactions,
          },
          excluded: {
            ...DEFAULT_TABLE_SORT,
            ...fromQuery?.tableSort?.excluded,
          },
          similar: {
            ...DEFAULT_TABLE_SORT,
            ...fromQuery?.tableSort?.similar,
          },
        },
        sectionExpanded: Boolean(fromQuery?.sectionExpanded),
      }, { syncUrl: false })

      setSelectedPresetId('')
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [amountBounds])

  useEffect(() => {
    if (!bootSectionExpandedRef.current) return

    bootSectionExpandedRef.current = false
    applySectionExpanded(true)
  }, [])

  const sourceOptions = useMemo(() => {
    const sources = new Set(consolidatedTransactions.map(tx => tx.source))

    return [...sources].sort((a, b) => a.localeCompare(b))
  }, [consolidatedTransactions])

  useEffect(() => {
    if (selectedSource === 'ALL') return
    if (sourceOptions.includes(selectedSource)) return

    setSelectedSource('ALL')
  }, [selectedSource, sourceOptions])

  const sectionFilter = { amountMin, amountMax, selectedSource, descriptionFilter }

  const sectionFilteredTransactions = useMemo(() => {
    return consolidatedTransactions.filter(tx => matchesSectionFilters(tx, sectionFilter))
  }, [consolidatedTransactions, amountMin, amountMax, selectedSource, descriptionFilter])

  // 2. Apply Timeframe Filter
  const timeframeTransactions = useMemo(() => {
    if (selectedMonth === 'ALL') return consolidatedTransactions
    return consolidatedTransactions.filter(tx => tx.month === parseInt(selectedMonth))
  }, [consolidatedTransactions, selectedMonth])

  const visibleTimeframeTransactions = useMemo(() => {
    return timeframeTransactions.filter(tx => matchesSectionFilters(tx, sectionFilter))
  }, [timeframeTransactions, amountMin, amountMax, selectedSource, descriptionFilter])

  const excludedTransactions = useMemo(() => {
    return consolidatedTransactions.filter(tx => excludedIds.has(tx.id))
  }, [consolidatedTransactions, excludedIds])

  const visibleExcludedTransactions = useMemo(() => {
    return excludedTransactions.filter(tx => matchesSectionFilters(tx, sectionFilter))
  }, [excludedTransactions, amountMin, amountMax, selectedSource, descriptionFilter])

  const similarTransactions = useMemo(() => {
    if (!similarQuery) return []

    return consolidatedTransactions.filter(tx => descriptionsAreSimilar(tx.description, similarQuery))
  }, [consolidatedTransactions, similarQuery])

  const visibleSimilarTransactions = useMemo(() => {
    return similarTransactions.filter(tx => matchesSectionFilters(tx, sectionFilter))
  }, [similarTransactions, amountMin, amountMax, selectedSource, descriptionFilter])

  // 3. Metrics Calculation
  const annualTotalNet = useMemo(() =>
    consolidatedTransactions
      .filter(tx => !excludedIds.has(tx.id))
      .reduce((sum, tx) => sum + tx.amount, 0)
  , [consolidatedTransactions, excludedIds])

  const averageMonthlySpend = annualTotalNet / 12

  const chartAverageMonthlySpend = useMemo(() => {
    const total = sectionFilteredTransactions
      .filter(tx => !excludedIds.has(tx.id))
      .reduce((sum, tx) => sum + tx.amount, 0)

    return total / 12
  }, [sectionFilteredTransactions, excludedIds])
  const timeframeGrossTotal = useMemo(() =>
    timeframeTransactions.reduce((sum, tx) => sum + tx.amount, 0)
  , [timeframeTransactions])

  const excludedTotal = useMemo(() => {
    return timeframeTransactions
      .filter(tx => excludedIds.has(tx.id))
      .reduce((sum, tx) => sum + tx.amount, 0)
  }, [timeframeTransactions, excludedIds])

  const totalSpendNet = timeframeGrossTotal - excludedTotal

  // 4. Top 10 List Calculation
  const top10Items = useMemo(() => {
    if (top10Mode === 'unique') return buildUniqueTop10(timeframeTransactions)
    return buildAbsoluteTop10(timeframeTransactions)
  }, [timeframeTransactions, top10Mode])

  function isTop10ItemIncluded(item) {
    return item.ids.every(id => !excludedIds.has(id))
  }

  const top10Total = useMemo(
    () => top10Items.reduce((sum, item) => sum + item.amount, 0),
    [top10Items],
  )

  const top10SharePct = useMemo(() => {
    if (totalSpendNet <= 0) return 0

    return (top10Total / totalSpendNet) * 100
  }, [top10Total, totalSpendNet])

  // 5. Monthly Aggregates for Chart
  const chartData = useMemo(() => {
    const data = MONTHS.map((name, index) => ({
      month: name,
      index,
      total: 0
    }))

    sectionFilteredTransactions.forEach(tx => {
      if (!excludedIds.has(tx.id)) {
        data[tx.month].total += tx.amount;
      }
    })

    return data
  }, [sectionFilteredTransactions, excludedIds])

  const chartScale = useMemo(() => {
    const values = chartData.map(d => d.total).concat(chartAverageMonthlySpend)
    const rawMin = Math.min(...values)
    const rawMax = Math.max(...values)
    const span = rawMax - rawMin || 1
    const padding = span * 0.08

    return {
      min: rawMin - padding,
      max: rawMax + padding,
    }
  }, [chartData, chartAverageMonthlySpend])

  const valueToChartPct = (val) => {
    const span = chartScale.max - chartScale.min
    if (span <= 0) return 50
    return ((val - chartScale.min) / span) * 100
  }

  // Handlers
  const toggleExclusion = (id) => {
    setExcludedIds(prev => {
      const newSet = new Set(prev)
      if (newSet.has(id)) newSet.delete(id)
      else newSet.add(id)
      return newSet
    })
  }

  function toggleExclusionMany(ids, currentlyAllIncluded) {
    setExcludedIds(prev => {
      const newSet = new Set(prev)

      if (currentlyAllIncluded) {
        ids.forEach(id => newSet.add(id))
      } else {
        ids.forEach(id => newSet.delete(id))
      }

      return newSet
    })
  }

  function selectMonthFromChart(monthIndex) {
    setSelectedMonth(prev => {
      if (prev !== 'ALL' && parseInt(prev) === monthIndex) return 'ALL'
      return String(monthIndex)
    })
  }

  function restoreAllExclusions() {
    if (excludedIds.size === 0) return

    const confirmed = window.confirm(
      `Restore ${excludedIds.size} excluded transaction${excludedIds.size === 1 ? '' : 's'} to all metrics?`
    )

    if (!confirmed) return

    setExcludedIds(new Set())
  }

  function searchSimilarDescriptions(tx) {
    setSimilarQuery(tx.description)
    setActiveTab('similar')
  }

  // Logic for the Select/Deselect All checkbox
  const isAllIncluded = top10Items.length > 0 && top10Items.every(isTop10ItemIncluded)

  const toggleAll = () => {
    const ids = top10Items.flatMap(item => item.ids)
    toggleExclusionMany(ids, isAllIncluded)
  }

  function toggleTop10Item(item) {
    toggleExclusionMany(item.ids, isTop10ItemIncluded(item))
  }

  function getCsvTransactionsForActiveTab() {
    if (activeTab === 'excluded') return visibleExcludedTransactions
    if (activeTab === 'similar')
      return visibleSimilarTransactions.filter(tx => !excludedIds.has(tx.id))

    return visibleTimeframeTransactions.filter(tx => !excludedIds.has(tx.id))
  }

  function downloadFilteredCsv() {
    const transactions = getCsvTransactionsForActiveTab()
    const csvText = buildTransactionsCsv(transactions)
    const monthPart = selectedMonth === 'ALL' ? 'full-year' : MONTHS[selectedMonth].toLowerCase()
    const tabPart = activeTab === 'chart' ? 'transactions' : activeTab

    downloadCsv(`${tabPart}-2025-${monthPart}.csv`, csvText)
  }

  function clearExpandTimeout() {
    clearTimeout(expandTimeoutRef.current)
    expandTimeoutRef.current = null
  }

  function expandSection() {
    const section = sectionRef.current
    if (!section) return

    const collapsedRect = getCollapsedFloatRect(section)
    collapsedRectRef.current = collapsedRect
    setFloatStyle(buildSectionFloatStyle(collapsedRect, { animate: false }))
    setExpandPhase('animating-in')

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setFloatStyle(buildSectionFloatStyle(getViewportRect(), { animate: true }))
        clearExpandTimeout()
        expandTimeoutRef.current = setTimeout(() => setExpandPhase('expanded'), SECTION_EXPAND_MS)
      })
    })
  }

  function collapseSection() {
    const placeholderRect = placeholderRef.current
      ? getCollapsedFloatRect(placeholderRef.current)
      : collapsedRectRef.current

    if (!placeholderRect) {
      setFloatStyle(null)
      setExpandPhase('collapsed')
      return
    }

    setExpandPhase('animating-out')
    setFloatStyle(buildSectionFloatStyle(placeholderRect, { animate: true }))
    clearExpandTimeout()
    expandTimeoutRef.current = setTimeout(() => {
      setFloatStyle(null)
      setExpandPhase('collapsed')
    }, SECTION_EXPAND_MS)
  }

  function dismissExpandedSection() {
    if (expandPhase === 'collapsed' || expandPhase === 'animating-out') return
    collapseSection()
  }

  function toggleSectionExpanded() {
    if (expandPhase === 'animating-in' || expandPhase === 'animating-out') return
    if (expandPhase === 'expanded') collapseSection()
    else expandSection()
  }

  useEffect(() => () => {
    clearExpandTimeout()
    clearShareToastTimeout()
  }, [])

  useEffect(() => {
    if (expandPhase === 'collapsed') return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [expandPhase])

  useEffect(() => {
    if (expandPhase === 'collapsed' || expandPhase === 'animating-out') return

    function handleKeyDown(event) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      dismissExpandedSection()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [expandPhase])

  const isSectionFloating = expandPhase !== 'collapsed'
  const tabBodyHeightClass = isSectionFloating ? 'flex-1 min-h-0' : TAB_BODY_HEIGHT_CLASS

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 p-4 md:p-8 font-sans">

      {/* Timeframe Slicer — fixed while scrolling */}
      <div className="fixed top-4 right-4 md:top-8 md:right-8 z-50 bg-white border border-slate-200 rounded-xl p-2 shadow-md flex items-center gap-3">
        <Filter className="w-5 h-5 text-slate-400 ml-2" />
        <select
          value={selectedMonth}
          onChange={(e) => setSelectedMonth(e.target.value)}
          className="bg-transparent border-none text-slate-700 font-medium focus:ring-0 cursor-pointer outline-none pr-4"
        >
          <option value="ALL">Full Year 2025</option>
          <hr />
          {MONTHS.map((m, i) => (
            <option key={m} value={i}>{m} 2025</option>
          ))}
        </select>
      </div>

      {/* HEADER — title + presets scroll; month slicer stays fixed */}
      <div className="max-w-7xl mx-auto mb-8 pr-[11.25rem] md:pr-[13rem] flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-2 leading-none">
            <Wallet className="w-8 h-8 text-blue-600 shrink-0" />
            Financial Canvas 2025
          </h1>
          <p className="text-slate-500 mt-1">Consolidated spending analytics (Full 2025 Data)</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetSettings}
            title="Reset all settings to defaults"
            aria-label="Reset all settings to defaults"
            className="bg-white border border-slate-200 rounded-xl p-2 shadow-md inline-flex items-center justify-center text-slate-400 hover:text-slate-700 transition-colors"
          >
            <RotateCcw className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={handleShareLink}
            title="Copy share link"
            aria-label="Copy share link"
            className="bg-white border border-slate-200 rounded-xl p-2 shadow-md inline-flex items-center justify-center text-slate-400 hover:text-slate-700 transition-colors"
          >
            <Share2 className="w-5 h-5" />
          </button>

          <div className="bg-white border border-slate-200 rounded-xl p-2 shadow-md flex items-center gap-3">
            <select
              value={selectedPresetId}
              onChange={handlePresetSelect}
              className="bg-transparent border-none text-slate-700 font-medium focus:ring-0 cursor-pointer outline-none min-w-[8rem] pr-4"
              aria-label="Saved presets"
            >
              <option value="">Saved presets…</option>
              {presets.map(preset => (
                <option key={preset.id} value={preset.id}>{preset.name}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleSavePreset}
              title="Save current view as preset"
              aria-label="Save current view as preset"
              className="inline-flex items-center justify-center text-slate-400 hover:text-slate-700 transition-colors"
            >
              <Save className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={handleDeletePreset}
              disabled={!selectedPresetId}
              title="Delete selected preset"
              aria-label="Delete selected preset"
              className="inline-flex items-center justify-center text-slate-400 hover:text-red-600 transition-colors mr-1 disabled:opacity-30 disabled:hover:text-slate-400 disabled:cursor-not-allowed"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto flex flex-col gap-6">

        {/* KPI CARDS ROW */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          
          {/* Total Spend KPI */}
          <div className="bg-white rounded-2xl p-6 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.1)] border border-slate-100 flex flex-col justify-between relative overflow-hidden">
            <div className="absolute top-0 right-0 w-24 h-24 bg-blue-50 rounded-bl-full -mr-4 -mt-4 transition-transform z-0"></div>
            <div className="relative z-10 flex justify-between items-start">
              <div>
                <p className="text-sm font-semibold text-slate-500 uppercase tracking-wider">Total Spend</p>
                <h2 className="text-3xl font-bold text-slate-900 mt-1.5">{formatCurrency(totalSpendNet)}</h2>
              </div>
              <div className="p-3 bg-blue-100 text-blue-600 rounded-xl">
                <Landmark className="w-6 h-6" />
              </div>
            </div>
            <div className="relative z-10 mt-4 text-sm text-slate-500 flex justify-between items-center min-h-6">
              <span>Timeframe: {selectedMonth === 'ALL' ? '12 Months' : `${MONTHS[selectedMonth]}`}</span>
              {excludedTotal > 0 ? (
                <button
                  type="button"
                  onClick={restoreAllExclusions}
                  title="Restore all excluded transactions"
                  className="text-amber-600 bg-amber-50 px-2 py-0.5 rounded text-xs font-medium border border-amber-200 cursor-pointer hover:bg-amber-100 hover:border-amber-300 transition-colors"
                >
                  -{formatCurrency(excludedTotal)} excluded
                </button>
              ) : (
                <span
                  className="invisible px-2 py-0.5 rounded text-xs font-medium border border-transparent select-none"
                  aria-hidden="true"
                >
                  -0₪ excluded
                </span>
              )}
            </div>
          </div>

          {/* Average Monthly Spend KPI */}
          <div className="bg-white rounded-2xl p-6 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.1)] border border-slate-100 flex flex-col justify-between relative overflow-hidden">
            <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-50 rounded-bl-full -mr-4 -mt-4 transition-transform z-0"></div>
            <div className="relative z-10 flex justify-between items-start">
              <div>
                <p className="text-sm font-semibold text-slate-500 uppercase tracking-wider">Avg Monthly Spend</p>
                <h2 className="text-3xl font-bold text-slate-900 mt-1.5">{formatCurrency(averageMonthlySpend)}</h2>
              </div>
              <div className="p-3 bg-emerald-100 text-emerald-600 rounded-xl">
                <TrendingDown className="w-6 h-6" />
              </div>
            </div>
            <p className="relative z-10 mt-4 text-sm text-slate-500">Full-year total ÷ 12 (respects exclusions)</p>
          </div>

          {/* Data Source KPI */}
          <div className="bg-white rounded-2xl p-6 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.1)] border border-slate-100 flex flex-col justify-between relative overflow-hidden">
            <div className="absolute top-0 right-0 w-24 h-24 bg-purple-50 rounded-bl-full -mr-4 -mt-4 transition-transform z-0"></div>
            <div className="relative z-10 flex justify-between items-start">
              <div>
                <p className="text-sm font-semibold text-slate-500 uppercase tracking-wider">Transactions Analyzed</p>
                <h2 className="text-3xl font-bold text-slate-900 mt-1.5">{timeframeTransactions.length}</h2>
              </div>
              <div className="p-3 bg-purple-100 text-purple-600 rounded-xl">
                <CreditCard className="w-6 h-6" />
              </div>
            </div>
            <p className="relative z-10 mt-4 text-sm text-slate-500">CC bills automatically excluded from bank feed.</p>
          </div>
        </div>

        {/* Top 10 — full-width fluid grid */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 flex flex-col">
          <div className="px-4 pt-4 pb-3 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
            <div className="flex items-center gap-4 pl-3">
              {/* Select/Deselect All Checkbox — aligned with list item checkboxes */}
              <label className="relative flex items-center cursor-pointer shrink-0" title="Select/Deselect All">
                <input 
                  type="checkbox" 
                  className="peer sr-only"
                  checked={isAllIncluded}
                  onChange={toggleAll}
                />
                <div className={`w-6 h-6 rounded border-2 flex items-center justify-center transition-colors ${
                  isAllIncluded ? 'bg-indigo-500 border-indigo-500' : 'border-slate-300 bg-white hover:border-indigo-400'
                }`}>
                  {isAllIncluded && (
                    <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </div>
              </label>
              
              <h3 className="text-lg font-bold text-slate-800">
                Top 10 Expenditures
              </h3>
              <span
                className="text-sm font-semibold text-slate-500 tabular-nums"
                title="Top 10 sum and share of timeframe total spend"
              >
                {formatCurrency(top10Total)}
                <span className="text-slate-300 font-medium mx-1.5">·</span>
                {top10SharePct.toFixed(1)}%
              </span>
            </div>
            <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium shadow-sm">
              <button
                type="button"
                onClick={() => setTop10Mode('absolute')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  top10Mode === 'absolute'
                    ? 'bg-indigo-500 text-white'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Absolute
              </button>
              <button
                type="button"
                onClick={() => setTop10Mode('unique')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  top10Mode === 'unique'
                    ? 'bg-indigo-500 text-white'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Unique
              </button>
            </div>
          </div>
          
          <div className="p-4">
            {top10Items.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                <p>No transactions found.</p>
              </div>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))] gap-3">
                {top10Items.map(item => (
                  <Top10Card
                    key={item.id}
                    item={item}
                    isExcluded={!isTop10ItemIncluded(item)}
                    onToggle={() => toggleTop10Item(item)}
                    formatCurrency={formatCurrency}
                    formatSourceLabel={formatSourceLabel}
                    onDescriptionClick={searchSimilarDescriptions}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Chart / Transactions tabs */}
        {isSectionFloating && (
          <div
            className="fixed inset-0 z-[55] bg-slate-900/25"
            onClick={dismissExpandedSection}
            aria-hidden="true"
          />
        )}
        {isSectionFloating && (
          <div
            ref={placeholderRef}
            aria-hidden="true"
            className="pointer-events-none invisible"
            style={{ height: collapsedRectRef.current?.height }}
          />
        )}
        <div
          ref={sectionRef}
          style={floatStyle || undefined}
          className={
            isSectionFloating
              ? 'bg-white flex flex-col overflow-hidden rounded-2xl border border-slate-200 shadow-[0_25px_50px_-12px_rgba(15,23,42,0.35)]'
              : 'bg-white rounded-2xl shadow-sm border border-slate-200 flex flex-col'
          }
        >
          <div className="flex items-center justify-between gap-2 flex-nowrap border-b border-slate-100 px-3 pt-2 shrink-0">
            <div className="flex gap-0.5 min-w-0">
              <button
                type="button"
                onClick={() => setActiveTab('chart')}
                className={`flex items-center gap-1.5 px-2.5 py-2 text-sm font-semibold border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'chart'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <BarChart3 className="w-4 h-4" />
                Monthly Spend
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('transactions')}
                className={`flex items-center gap-1.5 px-2.5 py-2 text-sm font-semibold border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'transactions'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <List className="w-4 h-4" />
                All Transactions
                <span className="text-xs font-medium bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded-md">
                  {visibleTimeframeTransactions.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('excluded')}
                className={`flex items-center gap-1.5 px-2.5 py-2 text-sm font-semibold border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'excluded'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Ban className="w-4 h-4" />
                Excluded
                <span className="text-xs font-medium bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded-md">
                  {visibleExcludedTransactions.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('similar')}
                className={`flex items-center gap-1.5 px-2.5 py-2 text-sm font-semibold border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'similar'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Search className="w-4 h-4" />
                Similar
                {similarQuery && (
                  <span className="text-xs font-medium bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded-md">
                    {visibleSimilarTransactions.length}
                  </span>
                )}
              </button>
            </div>

            <div className="flex items-center gap-1.5 pb-1.5 shrink-0">
              <div className="w-px h-5 bg-slate-200 mx-0.5" aria-hidden="true" />
              <input
                type="search"
                value={descriptionFilter}
                onChange={e => setDescriptionFilter(e.target.value)}
                placeholder="Description…"
                aria-label="Filter by description"
                className="w-20 sm:w-28 text-xs sm:text-sm font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 outline-none hover:border-slate-300 focus:border-blue-400 focus:ring-1 focus:ring-blue-400"
              />
              <select
                value={selectedSource}
                onChange={e => setSelectedSource(e.target.value)}
                aria-label="Filter by source"
                className="text-xs sm:text-sm font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 outline-none cursor-pointer hover:border-slate-300 focus:border-blue-400 focus:ring-1 focus:ring-blue-400"
              >
                <option value="ALL">All sources</option>
                {sourceOptions.map(source => (
                  <option key={source} value={source}>{formatSourceLabel(source)}</option>
                ))}
              </select>
              <AmountRangeSlider
                min={amountBounds.min}
                max={amountBounds.max}
                valueMin={amountMin}
                valueMax={amountMax}
                onChange={handleAmountRangeChange}
              />
              <div className="w-px h-5 bg-slate-200 mx-1" aria-hidden="true" />
              <button
                type="button"
                onClick={downloadFilteredCsv}
                title="Download filtered transactions as CSV"
                aria-label="Download filtered transactions as CSV"
                className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={toggleSectionExpanded}
                title={isSectionFloating ? 'Collapse section' : 'Expand section'}
                aria-label={isSectionFloating ? 'Collapse section' : 'Expand section'}
                className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
              >
                {isSectionFloating
                  ? <Minimize2 className="w-4 h-4" />
                  : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className={activeTab === 'chart' ? (isSectionFloating ? 'flex-1 min-h-0 flex flex-col' : undefined) : 'hidden'}>
            <div className={`flex flex-col p-6 ${tabBodyHeightClass}`}>
              {/* Custom CSS Bar Chart */}
              <div className="flex-1 min-h-0 w-full flex flex-col pt-2 pl-12 pr-4 pb-2">
                <div className="flex items-center justify-end gap-4 text-xs font-medium mb-2 shrink-0">
                  <div className="flex items-center gap-1.5 text-slate-600">
                    <div className="w-3 h-3 rounded-sm bg-blue-500"></div> Total Spend
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-600">
                    <div className="w-4 h-0.5 bg-emerald-500"></div> Avg. Benchmark
                  </div>
                </div>

                {/* Chart Area (Perfectly aligned bounding box) */}
                <div className="relative flex-1 min-h-0 w-full">

                  {/* Background Grid Lines (Y-Axis) — scaled to data range, not zero */}
                  <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
                    {[1, 0.75, 0.5, 0.25, 0].map(tick => {
                      const tickValue = chartScale.min + (chartScale.max - chartScale.min) * tick

                      return (
                        <div key={tick} className="border-b border-slate-100 w-full relative h-0">
                          <span className="absolute -top-2.5 left-0 text-[10px] text-slate-400 bg-white pr-2 -ml-12 w-12 text-right">
                            ₪{(tickValue / 1000).toFixed(0)}k
                          </span>
                        </div>
                      )
                    })}
                  </div>

                  {/* Bars */}
                  <div className="absolute inset-0 flex justify-between items-end gap-2 sm:gap-4 z-10">
                    {chartData.map((data, index) => {
                      const heightPct = valueToChartPct(data.total)
                      const isSelected = selectedMonth === 'ALL' || parseInt(selectedMonth) === index

                      return (
                        <button
                          key={data.month}
                          type="button"
                          onClick={() => selectMonthFromChart(index)}
                          title={selectedMonth !== 'ALL' && parseInt(selectedMonth) === index
                            ? `Clear ${data.month} filter`
                            : `Filter to ${data.month} 2025`}
                          className="flex flex-col items-center flex-1 h-full justify-end group relative cursor-pointer bg-transparent border-0 p-0"
                        >

                          {/* Tooltip on hover */}
                          <div className="opacity-0 group-hover:opacity-100 absolute -top-8 bg-slate-800 text-white text-xs py-1 px-2 rounded transition-opacity pointer-events-none whitespace-nowrap shadow-lg z-30">
                            {data.month}: {formatCurrency(data.total)}
                          </div>

                          {/* The Bar */}
                          <div
                            className={`w-full rounded-t-md transition-all duration-500 ease-in-out ${
                              isSelected
                                ? 'bg-gradient-to-t from-blue-600 to-blue-400 shadow-md group-hover:brightness-110'
                                : 'bg-slate-200 group-hover:bg-slate-300'
                            }`}
                            style={{ height: `${Math.max(heightPct, 2)}%` }}
                          ></div>
                        </button>
                      )
                    })}
                  </div>

                  {/* Average Line — rendered above bars */}
                  <div
                    className="absolute left-0 right-0 border-b-2 border-dashed border-emerald-500 z-20 pointer-events-none"
                    style={{ bottom: `${valueToChartPct(chartAverageMonthlySpend)}%` }}
                  >
                    <div className="absolute -top-3 right-0 bg-emerald-50 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded shadow-sm border border-emerald-200">
                      Avg: {formatCurrency(chartAverageMonthlySpend)}
                    </div>
                  </div>
                </div>

                {/* X-Axis Labels (Separated from the bar area) */}
                <div className="w-full flex justify-between items-center mt-2 gap-2 sm:gap-4 border-t border-slate-200 pt-2">
                  {chartData.map((data, index) => {
                    const isSelected = selectedMonth === 'ALL' || parseInt(selectedMonth) === index
                    return (
                      <button
                        key={data.month}
                        type="button"
                        onClick={() => selectMonthFromChart(index)}
                        className={`flex-1 text-center text-[10px] sm:text-xs font-medium transition-colors cursor-pointer bg-transparent border-0 p-0 ${isSelected ? 'text-slate-800' : 'text-slate-400 hover:text-slate-600'}`}
                      >
                        {data.month}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className={activeTab === 'chart' ? 'hidden' : `p-2 md:p-4 ${tabBodyHeightClass} flex flex-col`}>
            {similarQuery && (
              <p className={`px-3 pb-3 text-sm text-slate-500 shrink-0 ${activeTab === 'similar' ? '' : 'hidden'}`}>
                Similar to <span className="font-semibold text-slate-700">“{similarQuery}”</span>
                <span className="text-slate-400"> · across all months</span>
              </p>
            )}

            <div className={`flex-1 min-h-0 ${activeTab === 'transactions' ? '' : 'hidden'}`}>
              <TransactionsTable
                transactions={visibleTimeframeTransactions}
                excludedIds={excludedIds}
                onToggle={toggleExclusion}
                onToggleAll={toggleExclusionMany}
                dimExcluded={true}
                onDescriptionClick={searchSimilarDescriptions}
                emptyMessage="No transactions found for this timeframe."
                sortKey={tableSort.transactions.key}
                sortDir={tableSort.transactions.dir}
                onSortChange={(key, dir) => handleTableSortChange('transactions', key, dir)}
              />
            </div>

            <div className={`flex-1 min-h-0 ${activeTab === 'excluded' ? '' : 'hidden'}`}>
              <TransactionsTable
                transactions={visibleExcludedTransactions}
                excludedIds={excludedIds}
                onToggle={toggleExclusion}
                onToggleAll={toggleExclusionMany}
                dimExcluded={false}
                onDescriptionClick={searchSimilarDescriptions}
                emptyMessage="No excluded transactions yet. Uncheck a row to exclude it from metrics."
                sortKey={tableSort.excluded.key}
                sortDir={tableSort.excluded.dir}
                onSortChange={(key, dir) => handleTableSortChange('excluded', key, dir)}
              />
            </div>

            <div className={`flex-1 min-h-0 ${activeTab === 'similar' ? '' : 'hidden'}`}>
              <TransactionsTable
                transactions={visibleSimilarTransactions}
                excludedIds={excludedIds}
                onToggle={toggleExclusion}
                onToggleAll={toggleExclusionMany}
                dimExcluded={true}
                onDescriptionClick={searchSimilarDescriptions}
                emptyMessage={
                  similarQuery
                    ? 'No similar transactions found.'
                    : 'Click a transaction description in All Transactions or Excluded to search for similar ones.'
                }
                sortKey={tableSort.similar.key}
                sortDir={tableSort.similar.dir}
                onSortChange={(key, dir) => handleTableSortChange('similar', key, dir)}
              />
            </div>
          </div>
        </div>
      </div>

      <div
        role="status"
        aria-live="polite"
        className={`fixed bottom-6 left-1/2 z-[70] -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg transition-all duration-300 ${
          shareToastVisible
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-2 pointer-events-none'
        }`}
      >
        Link copied to clipboard
      </div>
    </div>
  )
}