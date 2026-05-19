import { expect } from "chai";
import hre, { ethers } from "hardhat";
import { FhevmType } from "@fhevm/mock-utils";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import type { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";

// State enum mirror: enum State { Setup, Open, Closed, Revealed }
const STATE_SETUP = 0n;
const STATE_OPEN = 1n;
const STATE_CLOSED = 2n;
const STATE_REVEALED = 3n;

const QUESTION = "Which feature should we build next?";
const OPTIONS = ["Dark mode", "Mobile app", "API access"];
const ONE_HOUR = 3600;

// Encrypt a single option index as an externalEuint8 + proof.
async function encryptIndex(
  contractAddress: string,
  voterAddress: string,
  index: number
): Promise<{ handle: Uint8Array; proof: Uint8Array }> {
  const input = hre.fhevm.createEncryptedInput(contractAddress, voterAddress);
  input.add8(index);
  const encrypted = await input.encrypt();
  return { handle: encrypted.handles[0], proof: encrypted.inputProof };
}

async function deployPoll(
  admin: HardhatEthersSigner,
  question: string = QUESTION,
  options: string[] = OPTIONS
) {
  const Factory = await ethers.getContractFactory("ZamaVotePoll");
  const poll = await Factory.connect(admin).deploy(admin.address, question, options);
  await poll.waitForDeployment();
  const address = await poll.getAddress();
  const contract = await ethers.getContractAt("ZamaVotePoll", address);
  return { poll: contract, address };
}

describe("ZamaVotePoll", function () {
  let admin: HardhatEthersSigner;
  let v1: HardhatEthersSigner;
  let v2: HardhatEthersSigner;
  let v3: HardhatEthersSigner;
  let outsider: HardhatEthersSigner;

  beforeEach(async function () {
    [admin, v1, v2, v3, outsider] = await ethers.getSigners();
  });

  // ───────────────────────────────────────────
  // Deployment / initial state
  // ───────────────────────────────────────────
  describe("deployment", function () {
    it("stores question, options and starts in Setup", async function () {
      const { poll } = await deployPoll(admin);
      expect(await poll.question()).to.equal(QUESTION);
      expect(await poll.optionCount()).to.equal(3n);
      expect(await poll.getOptions()).to.deep.equal(OPTIONS);
      expect(await poll.admin()).to.equal(admin.address);
      expect(await poll.state()).to.equal(STATE_SETUP);
      expect(await poll.voterCount()).to.equal(0n);
    });

    it("reverts InvalidOptionCount for fewer than 2 options", async function () {
      const Factory = await ethers.getContractFactory("ZamaVotePoll");
      await expect(
        Factory.connect(admin).deploy(admin.address, QUESTION, ["only one"])
      ).to.be.revertedWithCustomError(Factory, "InvalidOptionCount");
    });

    it("reverts InvalidOptionCount for more than 8 options", async function () {
      const Factory = await ethers.getContractFactory("ZamaVotePoll");
      const nine = Array.from({ length: 9 }, (_, i) => `opt${i}`);
      await expect(
        Factory.connect(admin).deploy(admin.address, QUESTION, nine)
      ).to.be.revertedWithCustomError(Factory, "InvalidOptionCount");
    });
  });

  // ───────────────────────────────────────────
  // addVoters
  // ───────────────────────────────────────────
  describe("addVoters", function () {
    it("admin registers voters and voterCount tracks them", async function () {
      const { poll } = await deployPoll(admin);
      await poll.connect(admin).addVoters([v1.address, v2.address]);
      expect(await poll.isVoter(v1.address)).to.equal(true);
      expect(await poll.isVoter(v2.address)).to.equal(true);
      expect(await poll.voterCount()).to.equal(2n);
    });

    it("non-admin cannot add voters", async function () {
      const { poll } = await deployPoll(admin);
      await expect(
        poll.connect(outsider).addVoters([v1.address])
      ).to.be.revertedWithCustomError(poll, "NotAdmin");
    });

    it("duplicate addresses do not inflate voterCount", async function () {
      const { poll } = await deployPoll(admin);
      await poll.connect(admin).addVoters([v1.address, v1.address]);
      await poll.connect(admin).addVoters([v1.address]);
      expect(await poll.voterCount()).to.equal(1n);
    });

    it("cannot add voters once voting is open", async function () {
      const { poll } = await deployPoll(admin);
      await poll.connect(admin).openVoting(ONE_HOUR);
      await expect(
        poll.connect(admin).addVoters([v1.address])
      ).to.be.revertedWithCustomError(poll, "NotSetup");
    });
  });

  // ───────────────────────────────────────────
  // openVoting
  // ───────────────────────────────────────────
  describe("openVoting", function () {
    it("admin opens voting, state becomes Open and deadline is set", async function () {
      const { poll } = await deployPoll(admin);
      const tx = await poll.connect(admin).openVoting(ONE_HOUR);
      await tx.wait();
      expect(await poll.state()).to.equal(STATE_OPEN);
      const now = await time.latest();
      expect(await poll.deadline()).to.equal(BigInt(now + ONE_HOUR));
    });

    it("non-admin cannot open voting", async function () {
      const { poll } = await deployPoll(admin);
      await expect(
        poll.connect(outsider).openVoting(ONE_HOUR)
      ).to.be.revertedWithCustomError(poll, "NotAdmin");
    });

    it("zero duration reverts InvalidDuration", async function () {
      const { poll } = await deployPoll(admin);
      await expect(
        poll.connect(admin).openVoting(0)
      ).to.be.revertedWithCustomError(poll, "InvalidDuration");
    });

    it("cannot open twice", async function () {
      const { poll } = await deployPoll(admin);
      await poll.connect(admin).openVoting(ONE_HOUR);
      await expect(
        poll.connect(admin).openVoting(ONE_HOUR)
      ).to.be.revertedWithCustomError(poll, "NotSetup");
    });
  });

  // ───────────────────────────────────────────
  // openPoll — allowlist + open in one transaction
  // ───────────────────────────────────────────
  describe("openPoll", function () {
    it("admin registers voters and opens in one call", async function () {
      const { poll } = await deployPoll(admin);
      const tx = await poll.connect(admin).openPoll([v1.address, v2.address], ONE_HOUR);
      await tx.wait();
      expect(await poll.state()).to.equal(STATE_OPEN);
      expect(await poll.voterCount()).to.equal(2n);
      expect(await poll.isVoter(v1.address)).to.equal(true);
      expect(await poll.isVoter(v2.address)).to.equal(true);
      const now = await time.latest();
      expect(await poll.deadline()).to.equal(BigInt(now + ONE_HOUR));
    });

    it("non-admin cannot openPoll", async function () {
      const { poll } = await deployPoll(admin);
      await expect(
        poll.connect(outsider).openPoll([v1.address], ONE_HOUR)
      ).to.be.revertedWithCustomError(poll, "NotAdmin");
    });

    it("zero duration reverts InvalidDuration", async function () {
      const { poll } = await deployPoll(admin);
      await expect(
        poll.connect(admin).openPoll([v1.address], 0)
      ).to.be.revertedWithCustomError(poll, "InvalidDuration");
    });

    it("cannot openPoll once already open", async function () {
      const { poll } = await deployPoll(admin);
      await poll.connect(admin).openPoll([v1.address], ONE_HOUR);
      await expect(
        poll.connect(admin).openPoll([v2.address], ONE_HOUR)
      ).to.be.revertedWithCustomError(poll, "NotSetup");
    });

    it("skips duplicate voter addresses", async function () {
      const { poll } = await deployPoll(admin);
      await poll.connect(admin).openPoll([v1.address, v1.address], ONE_HOUR);
      expect(await poll.voterCount()).to.equal(1n);
    });

    it("a voter registered via openPoll can cast a ballot", async function () {
      const { poll, address } = await deployPoll(admin);
      await poll.connect(admin).openPoll([v1.address], ONE_HOUR);
      const { handle, proof } = await encryptIndex(address, v1.address, 0);
      await expect(poll.connect(v1).castVote(handle, proof)).to.emit(poll, "VoteCast");
    });

    it("the admin can include themselves as a voter and vote", async function () {
      const { poll, address } = await deployPoll(admin);
      await poll.connect(admin).openPoll([admin.address, v1.address], ONE_HOUR);
      expect(await poll.isVoter(admin.address)).to.equal(true);
      const { handle, proof } = await encryptIndex(address, admin.address, 1);
      await expect(poll.connect(admin).castVote(handle, proof)).to.emit(poll, "VoteCast");
    });
  });

  // ───────────────────────────────────────────
  // castVote
  // ───────────────────────────────────────────
  describe("castVote", function () {
    async function openedPoll() {
      const { poll, address } = await deployPoll(admin);
      await poll.connect(admin).addVoters([v1.address, v2.address, v3.address]);
      await poll.connect(admin).openVoting(ONE_HOUR);
      return { poll, address };
    }

    it("a whitelisted voter casts a ballot", async function () {
      const { poll, address } = await openedPoll();
      const { handle, proof } = await encryptIndex(address, v1.address, 0);
      await expect(poll.connect(v1).castVote(handle, proof)).to.emit(poll, "VoteCast");
      expect(await poll.hasVoted(v1.address)).to.equal(true);
      expect(await poll.votedCount()).to.equal(1n);
    });

    it("non-whitelisted address cannot vote", async function () {
      const { poll, address } = await openedPoll();
      const { handle, proof } = await encryptIndex(address, outsider.address, 0);
      await expect(
        poll.connect(outsider).castVote(handle, proof)
      ).to.be.revertedWithCustomError(poll, "NotWhitelisted");
    });

    it("a voter cannot vote twice", async function () {
      const { poll, address } = await openedPoll();
      const first = await encryptIndex(address, v1.address, 0);
      await poll.connect(v1).castVote(first.handle, first.proof);
      const second = await encryptIndex(address, v1.address, 1);
      await expect(
        poll.connect(v1).castVote(second.handle, second.proof)
      ).to.be.revertedWithCustomError(poll, "AlreadyVoted");
    });

    it("cannot vote before voting is open", async function () {
      const { poll, address } = await deployPoll(admin);
      await poll.connect(admin).addVoters([v1.address]);
      const { handle, proof } = await encryptIndex(address, v1.address, 0);
      await expect(
        poll.connect(v1).castVote(handle, proof)
      ).to.be.revertedWithCustomError(poll, "NotOpen");
    });

    it("cannot vote after the deadline has passed", async function () {
      const { poll, address } = await openedPoll();
      await time.increase(ONE_HOUR + 1);
      const { handle, proof } = await encryptIndex(address, v1.address, 0);
      await expect(
        poll.connect(v1).castVote(handle, proof)
      ).to.be.revertedWithCustomError(poll, "VotingExpired");
    });

    it("cannot vote after the poll is closed", async function () {
      const { poll, address } = await openedPoll();
      await poll.connect(admin).closeVoting();
      const { handle, proof } = await encryptIndex(address, v1.address, 0);
      await expect(
        poll.connect(v1).castVote(handle, proof)
      ).to.be.revertedWithCustomError(poll, "NotOpen");
    });
  });

  // ───────────────────────────────────────────
  // closeVoting
  // ───────────────────────────────────────────
  describe("closeVoting", function () {
    it("admin can close at any time", async function () {
      const { poll } = await deployPoll(admin);
      await poll.connect(admin).openVoting(ONE_HOUR);
      await expect(poll.connect(admin).closeVoting()).to.emit(poll, "VotingClosed");
      expect(await poll.state()).to.equal(STATE_CLOSED);
    });

    it("a non-admin cannot close before the deadline", async function () {
      const { poll } = await deployPoll(admin);
      await poll.connect(admin).openVoting(ONE_HOUR);
      await expect(
        poll.connect(outsider).closeVoting()
      ).to.be.revertedWithCustomError(poll, "VotingNotEnded");
    });

    it("anyone can close once the deadline has passed", async function () {
      const { poll } = await deployPoll(admin);
      await poll.connect(admin).openVoting(ONE_HOUR);
      await time.increase(ONE_HOUR + 1);
      await expect(poll.connect(outsider).closeVoting()).to.emit(poll, "VotingClosed");
      expect(await poll.state()).to.equal(STATE_CLOSED);
    });

    it("cannot close a poll that is not open", async function () {
      const { poll } = await deployPoll(admin);
      await expect(
        poll.connect(admin).closeVoting()
      ).to.be.revertedWithCustomError(poll, "NotOpen");
    });
  });

  // ───────────────────────────────────────────
  // reveal
  // ───────────────────────────────────────────
  describe("reveal", function () {
    it("cannot reveal before the poll is closed", async function () {
      const { poll } = await deployPoll(admin);
      await poll.connect(admin).openVoting(ONE_HOUR);
      await expect(
        poll.connect(admin).reveal()
      ).to.be.revertedWithCustomError(poll, "NotClosed");
    });

    it("anyone can reveal once closed", async function () {
      const { poll } = await deployPoll(admin);
      await poll.connect(admin).openVoting(ONE_HOUR);
      await poll.connect(admin).closeVoting();
      await expect(poll.connect(outsider).reveal()).to.emit(poll, "PollRevealed");
      expect(await poll.state()).to.equal(STATE_REVEALED);
    });
  });

  // ───────────────────────────────────────────
  // finalize — close + reveal in one call, callable by anyone post-deadline
  // ───────────────────────────────────────────
  describe("finalize", function () {
    async function openedPoll() {
      const { poll, address } = await deployPoll(admin);
      await poll.connect(admin).openPoll([v1.address, v2.address], ONE_HOUR);
      return { poll, address };
    }

    it("anyone can finalize an expired poll: closes and reveals at once", async function () {
      const { poll } = await openedPoll();
      await time.increase(ONE_HOUR + 1);
      await expect(poll.connect(outsider).finalize())
        .to.emit(poll, "VotingClosed")
        .and.to.emit(poll, "PollRevealed");
      expect(await poll.state()).to.equal(STATE_REVEALED);
    });

    it("cannot finalize before the deadline", async function () {
      const { poll } = await openedPoll();
      await expect(
        poll.connect(outsider).finalize()
      ).to.be.revertedWithCustomError(poll, "VotingNotEnded");
    });

    it("cannot finalize a poll that never opened", async function () {
      const { poll } = await deployPoll(admin);
      await expect(
        poll.connect(admin).finalize()
      ).to.be.revertedWithCustomError(poll, "NotOpen");
    });

    it("cannot finalize twice", async function () {
      const { poll } = await openedPoll();
      await time.increase(ONE_HOUR + 1);
      await poll.connect(outsider).finalize();
      await expect(
        poll.connect(outsider).finalize()
      ).to.be.revertedWithCustomError(poll, "NotOpen");
    });

    it("finalize works after the admin closed voting early", async function () {
      const { poll } = await openedPoll();
      await poll.connect(admin).closeVoting();
      await time.increase(ONE_HOUR + 1);
      await expect(poll.connect(outsider).finalize()).to.emit(poll, "PollRevealed");
      expect(await poll.state()).to.equal(STATE_REVEALED);
    });

    it("finalize publishes the tallies for public decryption", async function () {
      const { poll, address } = await openedPoll();
      for (const voter of [v1, v2]) {
        const { handle, proof } = await encryptIndex(address, voter.address, 0);
        await poll.connect(voter).castVote(handle, proof);
      }
      await time.increase(ONE_HOUR + 1);
      await poll.connect(outsider).finalize();
      const handles = await poll.getEncryptedTallies();
      const tally0 = await hre.fhevm.publicDecryptEuint(FhevmType.euint64, handles[0]);
      expect(tally0).to.equal(2n);
    });
  });

  // ───────────────────────────────────────────
  // per-voter ballot — voter can decrypt their own choice, nobody else can
  // ───────────────────────────────────────────
  describe("per-voter ballot", function () {
    async function votedPoll(idx: number) {
      const { poll, address } = await deployPoll(admin);
      await poll.connect(admin).openPoll([v1.address], ONE_HOUR);
      const { handle, proof } = await encryptIndex(address, v1.address, idx);
      await poll.connect(v1).castVote(handle, proof);
      return { poll, address };
    }

    it("stores a ballot handle once a voter has cast", async function () {
      const { poll } = await votedPoll(1);
      expect(await poll.getBallot(v1.address)).to.not.equal(ethers.ZeroHash);
    });

    it("a voter can decrypt their own ballot to their chosen option", async function () {
      const { poll, address } = await votedPoll(2);
      const ballot = await poll.getBallot(v1.address);
      const choice = await hre.fhevm.userDecryptEuint(
        FhevmType.euint8,
        ballot,
        address,
        v1
      );
      expect(choice).to.equal(2n);
    });

    it("an address that has not voted has a zero ballot handle", async function () {
      const { poll } = await votedPoll(0);
      expect(await poll.getBallot(v2.address)).to.equal(ethers.ZeroHash);
    });
  });

  // ───────────────────────────────────────────
  // tally correctness — the core privacy guarantee
  // ───────────────────────────────────────────
  describe("ciphertext tallying", function () {
    it("counts encrypted ballots correctly: votes [0,1,0] -> tally [2,1,0]", async function () {
      const { poll, address } = await deployPoll(admin);
      await poll.connect(admin).addVoters([v1.address, v2.address, v3.address]);
      await poll.connect(admin).openVoting(ONE_HOUR);

      for (const [voter, idx] of [
        [v1, 0],
        [v2, 1],
        [v3, 0],
      ] as const) {
        const { handle, proof } = await encryptIndex(address, voter.address, idx);
        await poll.connect(voter).castVote(handle, proof);
      }
      expect(await poll.votedCount()).to.equal(3n);

      await poll.connect(admin).closeVoting();
      await poll.connect(admin).reveal();

      const handles = await poll.getEncryptedTallies();
      const results: bigint[] = [];
      for (const h of handles) {
        results.push(await hre.fhevm.publicDecryptEuint(FhevmType.euint64, h));
      }
      expect(results).to.deep.equal([2n, 1n, 0n]);
    });

    it("a poll where everyone picks the same option tallies to a clean sweep", async function () {
      const { poll, address } = await deployPoll(admin);
      await poll.connect(admin).addVoters([v1.address, v2.address, v3.address]);
      await poll.connect(admin).openVoting(ONE_HOUR);

      for (const voter of [v1, v2, v3]) {
        const { handle, proof } = await encryptIndex(address, voter.address, 2);
        await poll.connect(voter).castVote(handle, proof);
      }
      await poll.connect(admin).closeVoting();
      await poll.connect(admin).reveal();

      const handles = await poll.getEncryptedTallies();
      const results: bigint[] = [];
      for (const h of handles) {
        results.push(await hre.fhevm.publicDecryptEuint(FhevmType.euint64, h));
      }
      expect(results).to.deep.equal([0n, 0n, 3n]);
    });
  });

  // ───────────────────────────────────────────
  // HCU sanity — a single ballot on a max-size poll must fit one tx
  // ───────────────────────────────────────────
  describe("HCU budget", function () {
    it("casting a vote on an 8-option poll stays within one transaction", async function () {
      const eightOptions = Array.from({ length: 8 }, (_, i) => `Option ${i}`);
      const { poll, address } = await deployPoll(admin, QUESTION, eightOptions);
      await poll.connect(admin).addVoters([v1.address]);
      await poll.connect(admin).openVoting(ONE_HOUR);

      const { handle, proof } = await encryptIndex(address, v1.address, 5);
      const tx = await poll.connect(v1).castVote(handle, proof);
      const receipt = await tx.wait();
      expect(receipt!.gasUsed).to.be.lessThan(15_000_000n);

      await poll.connect(admin).closeVoting();
      await poll.connect(admin).reveal();
      const handles = await poll.getEncryptedTallies();
      const tally5 = await hre.fhevm.publicDecryptEuint(FhevmType.euint64, handles[5]);
      expect(tally5).to.equal(1n);
    });
  });
});
