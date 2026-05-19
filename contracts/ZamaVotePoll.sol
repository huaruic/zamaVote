// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint8, euint64, externalEuint8, ebool} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * @title ZamaVotePoll
 * @notice Confidential community voting on Zama fhEVM. Each whitelisted voter
 *         casts one encrypted option index; per-option tallies are accumulated
 *         in ciphertext so running counts stay hidden until the poll is
 *         revealed. "Private ballots. Public results."
 *
 * State machine: Setup → Open → Closed → Revealed
 * - Setup:    admin registers the voter allowlist
 * - Open:     whitelisted voters submit encrypted ballots until the deadline
 * - Closed:   voting ended; tallies still encrypted
 * - Revealed: tallies marked publicly decryptable; results are public
 *
 * One poll per deployed contract (no factory — MVP scope).
 */
contract ZamaVotePoll is ZamaEthereumConfig {
    // ─────────────────────────────────────────────
    // Errors
    // ─────────────────────────────────────────────
    error NotAdmin();
    error NotSetup();
    error NotOpen();
    error NotClosed();
    error VotingExpired();
    error VotingNotEnded();
    error NotWhitelisted();
    error AlreadyVoted();
    error InvalidOptionCount();
    error InvalidDuration();

    // ─────────────────────────────────────────────
    // Public state
    // ─────────────────────────────────────────────
    enum State { Setup, Open, Closed, Revealed }

    address public immutable admin;
    string public question;
    string[] public options;
    uint8 public immutable optionCount;

    State public state;
    uint256 public deadline;
    uint64 public voterCount;
    uint64 public votedCount;

    mapping(address => bool) public isVoter;
    mapping(address => bool) public hasVoted;

    // ─────────────────────────────────────────────
    // Encrypted state
    // ─────────────────────────────────────────────
    // _tally[i] = encrypted number of votes for options[i].
    euint64[] private _tally;

    // _ballot[voter] = that voter's encrypted option index. Decryption is
    // granted to the voter alone (FHE.allow on cast), so a voter can look up
    // their own choice while it stays hidden from everyone else — forever.
    mapping(address => euint8) private _ballot;

    // ─────────────────────────────────────────────
    // Events
    // ─────────────────────────────────────────────
    event VoterAdded(address indexed voter);
    event VotingOpened(uint256 deadline);
    event VoteCast(address indexed voter);
    event VotingClosed();
    event PollRevealed();

    /**
     * @param admin_    the poll administrator (allowlist, open, close, reveal).
     *                  Passed explicitly so PollFactory can set the creator as
     *                  admin instead of the factory contract itself.
     * @param question_ the poll question shown to voters
     * @param options_  2–8 option labels; encrypted ballots index into this list
     */
    constructor(address admin_, string memory question_, string[] memory options_) {
        if (options_.length < 2 || options_.length > 8) revert InvalidOptionCount();

        admin = admin_;
        question = question_;
        options = options_;
        optionCount = uint8(options_.length);
        state = State.Setup;

        // Initialise every tally to an encrypted zero so castVote can add to it.
        for (uint8 i = 0; i < options_.length; i++) {
            euint64 zero = FHE.asEuint64(0);
            FHE.allowThis(zero);
            _tally.push(zero);
        }
    }

    // ─────────────────────────────────────────────
    // Admin: voter allowlist
    // ─────────────────────────────────────────────
    /**
     * @notice Admin registers eligible voters. Duplicates are skipped so the
     *         same address never inflates voterCount twice.
     */
    function addVoters(address[] calldata voters) external {
        if (msg.sender != admin) revert NotAdmin();
        if (state != State.Setup) revert NotSetup();
        _registerVoters(voters);
    }

    /// @dev Registers each address on the allowlist; duplicates are skipped so
    ///      the same address never inflates voterCount twice.
    function _registerVoters(address[] calldata voters) private {
        for (uint256 i = 0; i < voters.length; i++) {
            address voter = voters[i];
            if (!isVoter[voter]) {
                isVoter[voter] = true;
                voterCount += 1;
                emit VoterAdded(voter);
            }
        }
    }

    // ─────────────────────────────────────────────
    // Admin: open voting
    // ─────────────────────────────────────────────
    /**
     * @notice Admin moves the poll from Setup to Open and starts the clock.
     * @param durationSeconds voting window length, added to block.timestamp
     */
    function openVoting(uint256 durationSeconds) external {
        if (msg.sender != admin) revert NotAdmin();
        if (state != State.Setup) revert NotSetup();
        if (durationSeconds == 0) revert InvalidDuration();

        deadline = block.timestamp + durationSeconds;
        state = State.Open;
        emit VotingOpened(deadline);
    }

    /**
     * @notice Admin convenience: register the allowlist and open voting in a
     *         single transaction — one signature, one gas fee — instead of a
     *         separate addVoters + openVoting pair.
     * @param voters          the voter allowlist (duplicates skipped)
     * @param durationSeconds voting window length, added to block.timestamp
     */
    function openPoll(address[] calldata voters, uint256 durationSeconds) external {
        if (msg.sender != admin) revert NotAdmin();
        if (state != State.Setup) revert NotSetup();
        if (durationSeconds == 0) revert InvalidDuration();

        _registerVoters(voters);

        deadline = block.timestamp + durationSeconds;
        state = State.Open;
        emit VotingOpened(deadline);
    }

    // ─────────────────────────────────────────────
    // Voter: cast an encrypted ballot
    // ─────────────────────────────────────────────
    /**
     * @notice A whitelisted voter casts one encrypted ballot.
     *         The ballot is an encrypted option index; for each option i the
     *         contract adds `(idx == i)` — cast from ebool to euint64, so 1 on
     *         a match and 0 otherwise — to that option's tally. A single
     *         encrypted index structurally guarantees exactly one vote: it is
     *         impossible to submit a malformed multi-vote ballot.
     *
     *         An out-of-range index simply matches no option and the ballot
     *         contributes zero everywhere (the voter still spends their vote).
     *
     * @param encIdx     externalEuint8 chosen option index, encrypted client-side
     * @param inputProof relayer-SDK proof covering encIdx
     */
    function castVote(externalEuint8 encIdx, bytes calldata inputProof) external {
        if (state != State.Open) revert NotOpen();
        if (block.timestamp > deadline) revert VotingExpired();
        if (!isVoter[msg.sender]) revert NotWhitelisted();
        if (hasVoted[msg.sender]) revert AlreadyVoted();

        // Mark voted before the FHE work so any revert below unwinds it.
        hasVoted[msg.sender] = true;
        votedCount += 1;

        euint8 idx = FHE.fromExternal(encIdx, inputProof);
        for (uint8 i = 0; i < optionCount; i++) {
            ebool hit = FHE.eq(idx, i);
            _tally[i] = FHE.add(_tally[i], FHE.asEuint64(hit));
            FHE.allowThis(_tally[i]);
        }

        // Persist the voter's own ballot. allowThis lets the handle survive
        // for later reads; allow grants decryption rights to the voter alone,
        // so only they can ever recover their own choice.
        _ballot[msg.sender] = idx;
        FHE.allowThis(idx);
        FHE.allow(idx, msg.sender);

        emit VoteCast(msg.sender);
    }

    // ─────────────────────────────────────────────
    // Close voting
    // ─────────────────────────────────────────────
    /**
     * @notice Ends the voting window. The admin may close at any time; anyone
     *         else may close only once the deadline has passed.
     */
    function closeVoting() external {
        if (state != State.Open) revert NotOpen();
        if (msg.sender != admin && block.timestamp <= deadline) revert VotingNotEnded();

        state = State.Closed;
        emit VotingClosed();
    }

    // ─────────────────────────────────────────────
    // Reveal results
    // ─────────────────────────────────────────────
    /**
     * @notice Marks every tally publicly decryptable so anyone can decrypt the
     *         final results via the Gateway. Callable by anyone once Closed —
     *         the tallies are meant to be public at this point.
     */
    function reveal() external {
        if (state != State.Closed) revert NotClosed();

        for (uint8 i = 0; i < optionCount; i++) {
            _tally[i] = FHE.makePubliclyDecryptable(_tally[i]);
            FHE.allowThis(_tally[i]);
        }

        state = State.Revealed;
        emit PollRevealed();
    }

    /**
     * @notice Ends an expired poll and publishes results in a single
     *         transaction — closes voting (if still open) and marks the
     *         tallies publicly decryptable. Callable by anyone once the
     *         deadline has passed, so no one has to wait on the admin.
     */
    function finalize() external {
        if (state != State.Open && state != State.Closed) revert NotOpen();
        if (block.timestamp <= deadline) revert VotingNotEnded();

        if (state == State.Open) {
            state = State.Closed;
            emit VotingClosed();
        }

        for (uint8 i = 0; i < optionCount; i++) {
            _tally[i] = FHE.makePubliclyDecryptable(_tally[i]);
            FHE.allowThis(_tally[i]);
        }

        state = State.Revealed;
        emit PollRevealed();
    }

    // ─────────────────────────────────────────────
    // Views
    // ─────────────────────────────────────────────
    /// @notice All option labels in index order.
    function getOptions() external view returns (string[] memory) {
        return options;
    }

    /// @notice Encrypted tally handle for one option (decryptable after reveal).
    function getEncryptedTally(uint8 index) external view returns (bytes32) {
        return bytes32(euint64.unwrap(_tally[index]));
    }

    /// @notice Encrypted tally handles for every option, in index order.
    function getEncryptedTallies() external view returns (bytes32[] memory) {
        bytes32[] memory handles = new bytes32[](optionCount);
        for (uint8 i = 0; i < optionCount; i++) {
            handles[i] = bytes32(euint64.unwrap(_tally[i]));
        }
        return handles;
    }

    /**
     * @notice Encrypted ballot handle for one voter. The handle is public, but
     *         only the voter holds decryption rights — so a voter can decrypt
     *         their own choice and nobody else can. Returns the zero handle
     *         for an address that has not voted.
     */
    function getBallot(address voter) external view returns (bytes32) {
        return bytes32(euint8.unwrap(_ballot[voter]));
    }
}
