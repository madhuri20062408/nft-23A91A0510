const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("NftCollection", function () {
  const NAME = "MyNFT";
  const SYMBOL = "MNFT";
  const MAX_SUPPLY = 5n;
  const BASE_URI = "https://example.com/metadata/";

  async function deployFixture() {
    const [owner, other, operator] = await ethers.getSigners();
    const Nft = await ethers.getContractFactory("NftCollection");
    const nft = await Nft.deploy(NAME, SYMBOL, MAX_SUPPLY, BASE_URI);
    await nft.waitForDeployment();
    return { nft, owner, other, operator };
  }

  it("initializes config correctly", async function () {
    const { nft } = await deployFixture();
    expect(await nft.name()).to.equal(NAME);
    expect(await nft.symbol()).to.equal(SYMBOL);
    expect(await nft.maxSupply()).to.equal(MAX_SUPPLY);
    expect(await nft.totalSupply()).to.equal(0n);
    expect(await nft.baseURI()).to.equal(BASE_URI);
  });

  it("only owner can mint and respects max supply", async function () {
    const { nft, owner, other } = await deployFixture();

    // non-owner cannot mint (Ownable v5 uses custom error, no string message)
    await expect(
      nft.connect(other).safeMint(other.address)
    ).to.be.reverted;

    // owner can mint up to MAX_SUPPLY
    for (let i = 0; i < Number(MAX_SUPPLY); i++) {
      await expect(nft.connect(owner).safeMint(owner.address))
        .to.emit(nft, "Transfer")
        .withArgs(ethers.ZeroAddress, owner.address, BigInt(i + 1));
    }

    expect(await nft.totalSupply()).to.equal(MAX_SUPPLY);
    expect(await nft.balanceOf(owner.address)).to.equal(MAX_SUPPLY);

    // cannot mint beyond max
    await expect(
      nft.connect(owner).safeMint(owner.address)
    ).to.be.revertedWith("Max supply reached");
  });

  it("mints to non-zero address only", async function () {
    const { nft, owner } = await deployFixture();

    await expect(
      nft.connect(owner).safeMint(ethers.ZeroAddress)
    ).to.be.revertedWith("Mint to zero address");
  });

  it("transfers update ownership and balances", async function () {
    const { nft, owner, other } = await deployFixture();

    await nft.safeMint(owner.address); // tokenId 1

    expect(await nft.ownerOf(1n)).to.equal(owner.address);
    expect(await nft.balanceOf(owner.address)).to.equal(1n);

    await expect(
      nft.transferFrom(owner.address, other.address, 1n)
    )
      .to.emit(nft, "Transfer")
      .withArgs(owner.address, other.address, 1n);

    expect(await nft.ownerOf(1n)).to.equal(other.address);
    expect(await nft.balanceOf(owner.address)).to.equal(0n);
    expect(await nft.balanceOf(other.address)).to.equal(1n);
  });

  it("enforces approvals and operator approvals", async function () {
    const { nft, owner, other, operator } = await deployFixture();

    await nft.safeMint(owner.address); // tokenId 1

    // approve single token
    await expect(nft.approve(other.address, 1n))
      .to.emit(nft, "Approval")
      .withArgs(owner.address, other.address, 1n);

    expect(await nft.getApproved(1n)).to.equal(other.address);

    // approved address can transfer
    await nft
      .connect(other)
      .transferFrom(owner.address, other.address, 1n);
    expect(await nft.ownerOf(1n)).to.equal(other.address);

    // mint another and test operator approval
    await nft.safeMint(owner.address); // tokenId 2

    await expect(
      nft.setApprovalForAll(operator.address, true)
    )
      .to.emit(nft, "ApprovalForAll")
      .withArgs(owner.address, operator.address, true);

    expect(
      await nft.isApprovedForAll(owner.address, operator.address)
    ).to.equal(true);

    await nft
      .connect(operator)
      .transferFrom(owner.address, other.address, 2n);
    expect(await nft.ownerOf(2n)).to.equal(other.address);
  });

  it("reverts on invalid transfers and approvals", async function () {
    const { nft, owner, other } = await deployFixture();

    // non-existent token
    await expect(
      nft.transferFrom(owner.address, other.address, 999n)
    ).to.be.reverted;

    await expect(nft.getApproved(999n)).to.be.reverted;

    // mint one and try unauthorized transfer
    await nft.safeMint(owner.address); // tokenId 1

    await expect(
      nft.connect(other).transferFrom(owner.address, other.address, 1n)
    ).to.be.reverted;
  });

  it("tokenURI works and reverts for non-existent token", async function () {
    const { nft, owner } = await deployFixture();

    await nft.safeMint(owner.address); // tokenId 1

    expect(await nft.tokenURI(1n)).to.equal(
      BASE_URI + "1"
    );

    await expect(nft.tokenURI(2n)).to.be.revertedWith(
      "URI query for nonexistent token"
    );
  });

  it("pause blocks minting", async function () {
    const { nft, owner, other } = await deployFixture();

    await nft.safeMint(owner.address); // tokenId 1

    // pause minting
    await nft.setMintPaused(true);

    // minting should revert
    await expect(
      nft.safeMint(owner.address)
    ).to.be.revertedWith("Mint paused");

    // transfers should still work
    await nft.transferFrom(owner.address, other.address, 1n);
    expect(await nft.ownerOf(1n)).to.equal(other.address);
  });

  it("mint + transfer gas usage is under a reasonable bound", async function () {
    const { nft, owner, other } = await deployFixture();

    const mintTx = await nft.safeMint(owner.address);
    const mintRcpt = await mintTx.wait();
    const mintGas = mintRcpt.gasUsed;

    const transferTx = await nft.transferFrom(
      owner.address,
      other.address,
      1n
    );
    const transferRcpt = await transferTx.wait();
    const transferGas = transferRcpt.gasUsed;

    const totalGas = mintGas + transferGas;

    // simple bound, adjust if needed
    expect(totalGas).to.be.lessThan(300000n);
  });
});
