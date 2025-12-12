// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Strings.sol";

/**
 * @title NftCollection
 * @dev ERC721 NFT collection with max supply, admin-only mint, and baseURI metadata.
 */
contract NftCollection is ERC721, Ownable {
    using Strings for uint256;

    uint256 public immutable maxSupply;
    uint256 private _totalMinted;
    string private _baseTokenURI;
    mapping(uint256 => address) private _owners;

    bool public mintPaused;

    event BaseURIUpdated(string newBaseURI);
    event MintPaused(bool paused);

    constructor(
        string memory name_,
        string memory symbol_,
        uint256 maxSupply_,
        string memory baseURI_
    ) ERC721(name_, symbol_) Ownable(msg.sender) {
        require(maxSupply_ > 0, "Max supply must be > 0");
        maxSupply = maxSupply_;
        _baseTokenURI = baseURI_;
    }

    // ----------- View functions -----------

    function totalSupply() public view returns (uint256) {
        return _totalMinted;
    }

    function baseURI() external view returns (string memory) {
        return _baseTokenURI;
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        require(_exists(tokenId), "URI query for nonexistent token");
        string memory base = _baseTokenURI;
        if (bytes(base).length == 0) {
            return "";
        }
        return string(abi.encodePacked(base, tokenId.toString()));
    }

    // ----------- Admin functions -----------

    function setBaseURI(string memory newBaseURI) external onlyOwner {
        _baseTokenURI = newBaseURI;
        emit BaseURIUpdated(newBaseURI);
    }

    function setMintPaused(bool paused) external onlyOwner {
        mintPaused = paused;
        emit MintPaused(paused);
    }

    /**
     * @dev Admin-only mint. Mints next tokenId starting from 1.
     */
    function safeMint(address to) external onlyOwner {
        require(!mintPaused, "Mint paused");
        require(to != address(0), "Mint to zero address");
        require(_totalMinted < maxSupply, "Max supply reached");

        uint256 tokenId = _totalMinted + 1;
        _totalMinted = tokenId;

        _safeMint(to, tokenId);
        _owners[tokenId] = to;
    }

    // ----------- Internal helpers -----------

    function _exists(uint256 tokenId) internal view returns (bool) {
        return _owners[tokenId] != address(0);
    }

    function _update(address to, uint256 tokenId, address auth)
        internal
        override
        returns (address)
    {
        address from = super._update(to, tokenId, auth);

        if (to == address(0)) {
            delete _owners[tokenId];
        } else {
            _owners[tokenId] = to;
        }

        return from;
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
