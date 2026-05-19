// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ZamaVotePoll} from "./ZamaVotePoll.sol";

/**
 * @title PollFactory
 * @notice Deploys ZamaVotePoll instances on demand so anyone can launch a
 *         confidential poll from the dapp without running a deploy script.
 *         The factory is deployed once; the frontend points at its address
 *         and reads `getPolls()` to list every poll ever created.
 *
 *         Each created poll's admin is the caller of `createPoll` — not the
 *         factory — so the creator keeps full control over their own poll.
 */
contract PollFactory {
    /// @notice Every poll created through this factory, in creation order.
    address[] public polls;

    event PollCreated(address indexed poll, address indexed creator, string question);

    /**
     * @notice Deploy a new ZamaVotePoll. Open to anyone.
     * @param question the poll question
     * @param options  2–8 option labels (validated by ZamaVotePoll's constructor)
     * @return poll    the address of the newly deployed poll
     */
    function createPoll(string calldata question, string[] calldata options)
        external
        returns (address poll)
    {
        ZamaVotePoll deployed = new ZamaVotePoll(msg.sender, question, options);
        poll = address(deployed);
        polls.push(poll);
        emit PollCreated(poll, msg.sender, question);
    }

    /// @notice Total number of polls created through this factory.
    function pollCount() external view returns (uint256) {
        return polls.length;
    }

    /// @notice All poll addresses, in creation order.
    function getPolls() external view returns (address[] memory) {
        return polls;
    }
}
