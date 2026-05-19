import path from "path";
import hre, { ethers } from "hardhat";

/**
 * Deploys the PollFactory — once. After this, anyone can create confidential
 * polls straight from the dapp UI; no further deploy runs are needed. Prints
 * the env var the frontend expects.
 */
async function main() {
  // FHEVM mock runtime needs an explicit bootstrap when running via
  // `hardhat run` against the in-process `hardhat` network.
  if (hre.network.name === "hardhat") {
    const extenderPath = path.join(
      require.resolve("@fhevm/hardhat-plugin"),
      "..",
      "internal",
      "EnvironmentExtender.js"
    );
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { fhevmContext } = require(extenderPath);
    const fhevmEnv = fhevmContext.get();
    if (!fhevmEnv.isDeployed) {
      fhevmEnv.setRunningInHHTest();
      await fhevmEnv.deploy();
    }
  } else {
    await hre.fhevm.initializeCLIApi();
  }

  const [deployer] = await ethers.getSigners();

  console.log("=== ZamaVote Factory Deployment ===");
  console.log("Deployer:", deployer.address);
  console.log("");

  const Factory = await ethers.getContractFactory("PollFactory");
  const factory = await Factory.connect(deployer).deploy();
  await factory.waitForDeployment();
  const factoryAddress = await factory.getAddress();
  console.log("PollFactory deployed at:", factoryAddress);

  console.log("");
  console.log("=== Frontend env (frontend/.env) ===");
  console.log(`VITE_FACTORY_ADDRESS=${factoryAddress}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
