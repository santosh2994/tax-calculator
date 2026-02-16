/* ============================================================
   TAX CRUNCH — ENGINE 2026
   Based on India Budget 2025/2026 New Tax Regime
   ============================================================ */

const SLABS = [
    { limit: 400000, rate: 0.00 },
    { limit: 800000, rate: 0.05 },
    { limit: 1200000, rate: 0.10 },
    { limit: 1600000, rate: 0.15 },
    { limit: 2000000, rate: 0.20 },
    { limit: 2400000, rate: 0.25 },
    { limit: Infinity, rate: 0.30 }
];

const STANDARD_DEDUCTION = 75000;
const REBATE_LIMIT = 1200000;
const REBATE_MAX = 60000; // Covers tax up to 12L (0-4L: 0, 4-8L: 20k, 8-12L: 40k total 60k)
const CESS_RATE = 0.04;

let taxChart = null;

document.addEventListener('DOMContentLoaded', () => {
    // Initialize Icons
    lucide.createIcons();

    // Elements
    const annualIncomeInput = document.getElementById('annualIncome');
    const variablePayInput = document.getElementById('variablePay');
    const pfMonthlyInput = document.getElementById('pfMonthly');
    const pfEmployerInput = document.getElementById('pfEmployer');
    const pfEmployeeInput = document.getElementById('pfEmployee');
    const isSalariedToggle = document.getElementById('isSalaried');

    // Initial Chart
    initChart();

    // Event Listeners
    [annualIncomeInput, variablePayInput, pfMonthlyInput, pfEmployerInput, pfEmployeeInput].forEach(el => {
        el.addEventListener('input', (e) => {
            const val = parseFloat(e.target.value) || 0;

            // PF Sync Logic
            if (e.target.id === 'pfEmployer') {
                pfEmployeeInput.value = val;
                pfMonthlyInput.value = Math.round(val / 12);
            } else if (e.target.id === 'pfEmployee') {
                pfEmployerInput.value = val;
                pfMonthlyInput.value = Math.round(val / 12);
            } else if (e.target.id === 'pfMonthly') {
                const annual = Math.round(val * 12);
                pfEmployeeInput.value = annual;
                pfEmployerInput.value = annual;
            }
            calculateTax();
        });
    });

    isSalariedToggle.addEventListener('change', calculateTax);
    document.getElementById('copyDetails').addEventListener('click', copyBreakdown);
});

function calculateTax() {
    const baseSalary = parseFloat(document.getElementById('annualIncome').value) || 0;
    const variablePay = parseFloat(document.getElementById('variablePay').value) || 0;
    const pfEmployee = parseFloat(document.getElementById('pfEmployee').value) || 0;
    const isSalaried = document.getElementById('isSalaried').checked;

    const grossIncome = baseSalary + variablePay;
    const deductions = isSalaried ? STANDARD_DEDUCTION : 0;
    const netTaxableIncome = Math.max(0, grossIncome - deductions);

    let baseTax = 0;
    const slabBreakdown = [];

    let tempIncome = netTaxableIncome;
    let prevLimit = 0;

    for (let i = 0; i < SLABS.length; i++) {
        const slab = SLABS[i];
        const currentLimit = slab.limit;
        const currentRate = slab.rate;

        let taxableInSlab = 0;

        if (tempIncome > 0) {
            const range = currentLimit - prevLimit;
            taxableInSlab = Math.min(tempIncome, range);
            const taxForSlab = taxableInSlab * currentRate;
            baseTax += taxForSlab;

            if (taxableInSlab > 0 || i === 0) {
                slabBreakdown.push({
                    range: currentLimit === Infinity ? `${formatInrShort(prevLimit)}+` : `${formatInrShort(prevLimit)} - ${formatInrShort(currentLimit)}`,
                    rate: `${(currentRate * 100).toFixed(0)}%`,
                    tax: taxForSlab
                });
            }

            tempIncome -= taxableInSlab;
        }
        prevLimit = currentLimit;
    }

    // Apply Rebate Section 87A
    let rebateAmount = 0;
    if (netTaxableIncome <= REBATE_LIMIT) {
        rebateAmount = baseTax;
        baseTax = 0;
    }

    // Surcharge
    let surcharge = 0;
    if (netTaxableIncome > 5000000 && netTaxableIncome <= 10000000) surcharge = baseTax * 0.10;
    else if (netTaxableIncome > 10000000 && netTaxableIncome <= 20000000) surcharge = baseTax * 0.15;
    else if (netTaxableIncome > 20000000) surcharge = baseTax * 0.25;

    // Cess
    const taxAfterSurcharge = baseTax + surcharge;
    const educationCess = taxAfterSurcharge * CESS_RATE;

    const totalTax = taxAfterSurcharge + educationCess;
    const monthlyInHand = Math.max(0, (grossIncome - totalTax - pfEmployee) / 12);

    // Update UI elements
    updateUI(grossIncome, deductions, slabBreakdown, rebateAmount, surcharge, educationCess, totalTax, monthlyInHand, pfEmployee);
}

function updateUI(gross, ded, breakdown, rebate, surcharge, cess, total, monthly, pf) {
    const slabContainer = document.getElementById('slabContainer');
    const extraDetails = document.getElementById('extraDetails');
    const summaryCard = document.getElementById('summaryCard');

    if (gross <= 0) {
        slabContainer.innerHTML = '<div class="empty-state">Enter salary to see details</div>';
        document.getElementById('statInHand').querySelector('.value').textContent = '₹0';
        document.getElementById('statTax').querySelector('.value').textContent = '₹0';
        summaryCard.style.display = 'none';
        updateChart(0, 0);
        return;
    }

    // Main stats
    document.getElementById('statInHand').querySelector('.value').textContent = formatInr(monthly);
    document.getElementById('statTax').querySelector('.value').textContent = formatInr(total);

    // Slab table
    slabContainer.innerHTML = breakdown.map(item => `
        <div class="slab-row">
            <span class="slab-range">${item.range}</span>
            <span class="slab-rate">${item.rate}</span>
            <span class="tax-amt">${formatInr(item.tax)}</span>
        </div>
    `).join('');

    // Extra details
    extraDetails.innerHTML = `
        <div class="detail-row"><span>Standard Deduction</span><span class="val">- ${formatInr(ded)}</span></div>
        ${pf > 0 ? `<div class="detail-row"><span>Employee PF (Annual Deduction)</span><span class="val">- ${formatInr(pf)}</span></div>` : ''}
        ${rebate > 0 ? `<div class="detail-row"><span>Section 87A Rebate</span><span class="val" style="color: var(--secondary)">- ${formatInr(rebate)}</span></div>` : ''}
        ${surcharge > 0 ? `<div class="detail-row"><span>Surcharge</span><span class="val">+ ${formatInr(surcharge)}</span></div>` : ''}
        <div class="detail-row"><span>Health & Education Cess (4%)</span><span class="val">+ ${formatInr(cess)}</span></div>
    `;

    // Summary
    summaryCard.style.display = 'flex';
    const effectiveRate = gross > 0 ? ((total / gross) * 100).toFixed(2) : 0;
    document.getElementById('effectiveRate').textContent = `${effectiveRate}%`;

    if (rebate > 0) {
        document.getElementById('rebateStatus').textContent = '✅ Zero tax due to Sec 87A rebate!';
        document.getElementById('rebateStatus').style.color = 'var(--secondary)';
    } else {
        document.getElementById('rebateStatus').textContent = '💡 You are above the rebate threshold.';
        document.getElementById('rebateStatus').style.color = 'var(--text-dim)';
    }

    updateChart(total, gross - total);
}

function initChart() {
    const ctx = document.getElementById('taxChart').getContext('2d');
    taxChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Total Tax', 'Take Home'],
            datasets: [{
                data: [0, 100],
                backgroundColor: ['#6366f1', '#10b981'],
                borderWidth: 0,
                hoverOffset: 10
            }]
        },
        options: {
            cutout: '75%',
            plugins: {
                legend: { display: false }
            },
            animation: {
                duration: 1000,
                easing: 'easeOutQuart'
            }
        }
    });
}

function updateChart(tax, home) {
    if (taxChart) {
        taxChart.data.datasets[0].data = [tax, home];
        taxChart.update();

        // Custom Legend in legend div
        const legendDiv = document.getElementById('chartLegend');
        const taxPercent = home + tax > 0 ? ((tax / (home + tax)) * 100).toFixed(1) : 0;
        const homePercent = home + tax > 0 ? ((home / (home + tax)) * 100).toFixed(1) : 100;

        legendDiv.innerHTML = `
            <div style="display: flex; flex-direction: column; gap: 8px;">
                <div style="display: flex; align-items: center; gap: 8px; font-size: 0.85rem;">
                    <span style="width: 12px; height: 12px; background: #6366f1; border-radius: 3px;"></span>
                    <span>Tax: ${taxPercent}%</span>
                </div>
                <div style="display: flex; align-items: center; gap: 8px; font-size: 0.85rem;">
                    <span style="width: 12px; height: 12px; background: #10b981; border-radius: 3px;"></span>
                    <span>Take Home: ${homePercent}%</span>
                </div>
            </div>
        `;
    }
}

function formatInr(num) {
    return '₹' + Math.round(num).toLocaleString('en-IN');
}

function formatInrShort(num) {
    if (num === 0) return '0';
    if (num >= 10000000) return (num / 10000000).toFixed(1) + ' Cr';
    if (num >= 100000) return (num / 100000).toFixed(1) + ' L';
    if (num >= 1000) return (num / 1000).toFixed(1) + ' K';
    return num.toString();
}

function copyBreakdown() {
    const gross = document.getElementById('annualIncome').value;
    const tax = document.getElementById('statTax').querySelector('.value').textContent;
    const inhand = document.getElementById('statInHand').querySelector('.value').textContent;
    const rate = document.getElementById('effectiveRate').textContent;

    const text = `💰 TaxCrunch Breakdown (2026)\n` +
        `---------------------------\n` +
        `Annual Salary: ₹${Number(gross).toLocaleString('en-IN')}\n` +
        `Income Tax: ${tax}\n` +
        `Take Home (Monthly): ${inhand}\n` +
        `Effective Tax Rate: ${rate}\n` +
        `---------------------------\n` +
        `Calculated using TaxCrunch Web Engine`;

    navigator.clipboard.writeText(text).then(() => {
        showToast('✅ Breakdown copied to clipboard!');
    });
}

function showToast(msg) {
    const toast = document.getElementById('toast');
    document.getElementById('toastMsg').textContent = msg;
    toast.classList.add('show');
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}
