const { runAuthenticationTests } = require('./authentication-tests');
const { runProductTests } = require('./product-tests');
const { runOrderTests } = require('./order-tests');
const { runPaymentTests } = require('./payment-tests');
const { runSecurityTests } = require('./security-tests');
const { runLoadTest } = require('./load-test');

async function main() {
    const allResults = [
        ...(await runAuthenticationTests()),
        ...(await runProductTests()),
        ...(await runOrderTests()),
        ...(await runPaymentTests()),
        ...(await runSecurityTests()),
        ...(await runLoadTest())
    ];

    console.log('\n=== CHIRO FRESH DELIVERY SYSTEM — TEST EXECUTION SUMMARY ===\n');
    for (const r of allResults) {
        console.log(`[${r.status}] ${r.id} (${r.suite}): ${r.description}`);
        console.log(`       Expected: ${r.expected}`);
        console.log(`       Actual  : ${r.actual}`);
    }

    const passed = allResults.filter(r => r.status === 'PASS').length;
    const failed = allResults.filter(r => r.status === 'FAIL').length;
    console.log(`\nTotal: ${allResults.length} | Passed: ${passed} | Failed: ${failed}\n`);

    if (failed > 0) process.exit(1);
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
