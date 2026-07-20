const spendExclusionPatterns = [
	
    {
		reason: 'Technical investment allocation',
		pattern: /^ני"ע-/,
	},
	{
		reason: 'Foreign exchange transfer',
		pattern: /^מטח-/,
	},
	{
		reason: 'Monthly pension allocation',
		pattern: /גמל להשקעה/,
	},
]

const spendExclusionOverrides = [
	{
		date: '2025-09-17',
		description: 'ני"ע-קניה-נט',
		amount: 100019.21,
		reason: 'Technical investment allocation',
	},
]

export function getSpendExclusion(tx) {
	const override = spendExclusionOverrides.find(rule => matchesOverride(rule, tx))
	if (override) return override.reason

	const text = `${tx.description} ${tx.source}`

	const matchedRule = spendExclusionPatterns.find(rule => rule.pattern.test(text))
	if (matchedRule) return matchedRule.reason

	return null
}

function matchesOverride(rule, tx) {
	return rule.date === tx.date
		&& rule.description === tx.description
		&& Math.abs(rule.amount - tx.amount) < 0.001
}
