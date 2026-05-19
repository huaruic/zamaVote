import { expect } from "chai";
import { ethers } from "hardhat";
import type { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";

const QUESTION = "Which feature should we build next?";
const OPTIONS = ["Dark mode", "Mobile app", "API access"];

async function deployFactory() {
  const Factory = await ethers.getContractFactory("PollFactory");
  const factory = await Factory.deploy();
  await factory.waitForDeployment();
  return factory;
}

describe("PollFactory", function () {
  let creator1: HardhatEthersSigner;
  let creator2: HardhatEthersSigner;

  beforeEach(async function () {
    [creator1, creator2] = await ethers.getSigners();
  });

  it("starts with no polls", async function () {
    const factory = await deployFactory();
    expect(await factory.pollCount()).to.equal(0n);
    expect(await factory.getPolls()).to.deep.equal([]);
  });

  it("createPoll deploys a poll, records it and emits PollCreated", async function () {
    const factory = await deployFactory();
    await expect(factory.connect(creator1).createPoll(QUESTION, OPTIONS)).to.emit(
      factory,
      "PollCreated"
    );
    expect(await factory.pollCount()).to.equal(1n);
    expect((await factory.getPolls()).length).to.equal(1);
  });

  it("created poll carries the given question and options", async function () {
    const factory = await deployFactory();
    await factory.connect(creator1).createPoll(QUESTION, OPTIONS);
    const [pollAddr] = await factory.getPolls();
    const poll = await ethers.getContractAt("ZamaVotePoll", pollAddr);
    expect(await poll.question()).to.equal(QUESTION);
    expect(await poll.getOptions()).to.deep.equal(OPTIONS);
  });

  it("created poll's admin is the caller, not the factory", async function () {
    const factory = await deployFactory();
    await factory.connect(creator1).createPoll(QUESTION, OPTIONS);
    const [pollAddr] = await factory.getPolls();
    const poll = await ethers.getContractAt("ZamaVotePoll", pollAddr);
    expect(await poll.admin()).to.equal(creator1.address);
    expect(await poll.admin()).to.not.equal(await factory.getAddress());
  });

  it("anyone can create polls and each is tracked independently", async function () {
    const factory = await deployFactory();
    await factory.connect(creator1).createPoll(QUESTION, OPTIONS);
    await factory.connect(creator2).createPoll("Ship it?", ["Yes", "No"]);

    expect(await factory.pollCount()).to.equal(2n);
    const polls = await factory.getPolls();
    expect(polls.length).to.equal(2);

    const second = await ethers.getContractAt("ZamaVotePoll", polls[1]);
    expect(await second.admin()).to.equal(creator2.address);
    expect(await second.question()).to.equal("Ship it?");
  });

  it("reverts InvalidOptionCount when given fewer than 2 options", async function () {
    const factory = await deployFactory();
    await expect(
      factory.connect(creator1).createPoll(QUESTION, ["only one"])
    ).to.be.revertedWithCustomError(
      await ethers.getContractFactory("ZamaVotePoll"),
      "InvalidOptionCount"
    );
  });
});
