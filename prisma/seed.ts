async function main() {
  console.log("No database seed is required. Grammar points are stored in source data.");
}

main().catch((error) => {
  console.error("Seed failed", error);
  process.exit(1);
});
