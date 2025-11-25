const STORAGE_KEYS = {
  wallet: "walletData",
  walletConnected: "walletConnected",
  supply: "supplyPositions",
  borrow: "borrowPositions",
};

const TOKEN_PLACEHOLDER_ICON = "./crypto/assets/placeholder.svg";
const PROTOCOL_PLACEHOLDER_ICON = "./crypto/networks/placeholder.svg";
let borrowRouteTimer = null;

const state = {
  data: null,
  section: "markets",
  marketTab: "supply",
  walletConnected: localStorage.getItem(STORAGE_KEYS.walletConnected) === "true",
  wallet: readJson(STORAGE_KEYS.wallet, null),
  supplyPositions: readJson(STORAGE_KEYS.supply, []),
  borrowPositions: readJson(STORAGE_KEYS.borrow, []),
};

async function init() {
  try {
    const res = await fetch("./mock-data.json");
    if (!res.ok) throw new Error("Failed to load data");
    state.data = await res.json();

    if (state.walletConnected && !state.wallet) {
      state.wallet = createDemoWallet();
      persistWallet();
    }

    hydrateNavigation();
    hydrateMarketTabs();
    hydrateWalletControls();
    hydrateModals();
    setupDropdowns();

    renderAll();
  } catch (error) {
    console.error("Failed to initialize app:", error);
    document.body.innerHTML = `<div style="padding: 40px; text-align: center;"><h2>Failed to load application</h2><p>Please refresh the page.</p></div>`;
  }
}

function hydrateNavigation() {
  // Set initial active state
  document.querySelectorAll(".nav-link").forEach((link) => {
    link.classList.toggle("active", link.dataset.section === state.section);
  });

  document.querySelectorAll(".nav-link").forEach((btn) => {
    btn.addEventListener("click", () => {
      const section = btn.dataset.section;
      if (!section) return;
      state.section = section;
      document.querySelectorAll(".nav-link").forEach((link) => link.classList.remove("active"));
      btn.classList.add("active");
      showSection(section);
    });
  });

  document.querySelectorAll("[data-section-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.sectionJump;
      if (!target) return;
      document.querySelector(`.nav-link[data-section="${target}"]`)?.click();
    });
  });
}

function hydrateMarketTabs() {
  document.querySelectorAll(".market-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.marketTab;
      if (!target) return;
      state.marketTab = target;
      document.querySelectorAll(".market-tab").forEach((btn) => btn.classList.remove("active"));
      tab.classList.add("active");
      document.getElementById("supplyMarket").classList.toggle("hidden", target !== "supply");
      document.getElementById("borrowMarket").classList.toggle("hidden", target !== "borrow");
      document.getElementById("borrowDisabledNote").classList.toggle("hidden", target !== "borrow");
      renderMarkets();
    });
  });
}

function hydrateWalletControls() {
  const connectBtn = document.getElementById("connectWallet");
  connectBtn.addEventListener("click", () => {
    if (!state.walletConnected) {
      connectWallet();
    } else {
      openWalletDrawer();
    }
  });
  updateWalletButton();

  document.querySelectorAll("[data-close='drawer']").forEach((el) => {
    el.addEventListener("click", closeWalletDrawer);
  });
  document.querySelectorAll("[data-close='topup']").forEach((el) => {
    el.addEventListener("click", closeTopUpModal);
  });
  document.getElementById("openTopUp")?.addEventListener("click", openTopUpModal);
  document.getElementById("topUpForm")?.addEventListener("submit", handleTopUp);
  document.getElementById("disconnectWallet")?.addEventListener("click", disconnectWallet);
  document.getElementById("copyAddress")?.addEventListener("click", copyAddress);
  document.getElementById("resetApp")?.addEventListener("click", resetAllData);

  const themeToggle = document.getElementById("themeToggle");
  const savedTheme = localStorage.getItem("theme");
  if (savedTheme === "light") {
    document.body.classList.add("light");
    themeToggle.textContent = "Dark";
  }
  themeToggle.addEventListener("click", () => {
    document.body.classList.toggle("light");
    const isLight = document.body.classList.contains("light");
    themeToggle.textContent = isLight ? "Dark" : "Light";
    localStorage.setItem("theme", isLight ? "light" : "dark");
  });
}

function hydrateModals() {
  document.querySelector("[data-close='deposit']")?.addEventListener("click", closeDepositModal);
  document.querySelector("[data-close='borrow']")?.addEventListener("click", closeBorrowModal);
  document.querySelector("[data-close='repay']")?.addEventListener("click", closeRepayModal);
  document.getElementById("depositClose")?.addEventListener("click", closeDepositModal);
  document.getElementById("borrowClose")?.addEventListener("click", closeBorrowModal);
  document.getElementById("repayClose")?.addEventListener("click", closeRepayModal);
  document.getElementById("depositConfirm")?.addEventListener("click", confirmDeposit);
  document.getElementById("borrowConfirm")?.addEventListener("click", confirmBorrow);
  document.getElementById("repayConfirm")?.addEventListener("click", confirmRepay);
  document.querySelector("[data-close='borrowDetails']")?.addEventListener("click", closeBorrowDetailsModal);
  document.getElementById("borrowDetailsClose")?.addEventListener("click", closeBorrowDetailsModal);

  // Max buttons
  document.getElementById("depositMax")?.addEventListener("click", () => {
    const symbol = document.getElementById("depositConfirm")?.dataset.asset;
    if (!symbol) return;
    const balance = getWalletBalance(symbol);
    document.getElementById("depositAmount").value = balance.toFixed(6);
    updateConversion("deposit", "depositAssetTitle", "depositAmount", "depositConversion");
  });
  
  document.getElementById("borrowMax")?.addEventListener("click", () => {
    const borrowPower = getTotalCollateralUsd() * 0.6 - getTotalBorrowUsd();
    const symbol = document.getElementById("borrowConfirm")?.dataset.asset;
    if (!symbol) return;
    const assetMeta = getAssetMeta(symbol);
    const price = assetMeta?.priceUsd || 1;
    const unit = getCurrentUnit("borrow");
    let maxAmount = borrowPower / price;
    if (unit === "usd") {
      document.getElementById("borrowAmountInput").value = borrowPower.toFixed(2);
    } else {
      document.getElementById("borrowAmountInput").value = maxAmount.toFixed(6);
    }
    updateConversion("borrow", "borrowConfirm", "borrowAmountInput", "borrowConversion");
    renderBorrowRoute();
  });
  
  document.getElementById("topUpMax")?.addEventListener("click", () => {
    // Top-up doesn't have a max limit, but we can leave it empty or set a high placeholder
    // For now, just clear to let user enter any amount
  });

  // Unit toggles
  setupUnitToggle("topUp", "topUpAsset", "topUpAmount", "topUpConversion");
  setupUnitToggle("deposit", "depositAssetTitle", "depositAmount", "depositConversion");
  setupUnitToggle("borrow", "borrowConfirm", "borrowAmountInput", "borrowConversion");
  setupUnitToggle("repay", "repayFromAsset", "repayAmount", "repayConversion");
}

function connectWallet() {
  state.walletConnected = true;
  localStorage.setItem(STORAGE_KEYS.walletConnected, "true");
  if (!state.wallet) {
    state.wallet = createDemoWallet();
    persistWallet();
  }
  updateWalletButton();
  renderAll();
}

function disconnectWallet() {
  state.walletConnected = false;
  localStorage.removeItem(STORAGE_KEYS.walletConnected);
  closeWalletDrawer();
  updateWalletButton();
  renderAll();
}

function updateWalletButton() {
  const btn = document.getElementById("connectWallet");
  if (state.walletConnected && state.wallet) {
    btn.textContent = truncateAddress(state.wallet.address);
    btn.classList.remove("primary");
    btn.classList.add("ghost");
  } else {
    btn.textContent = "Connect Wallet";
    btn.classList.add("primary");
    btn.classList.remove("ghost");
  }
}

function showSection(section) {
  document.querySelectorAll("main > section").forEach((sec) => {
    sec.classList.toggle("active", sec.id === section);
  });
}

function renderAll() {
  showSection(state.section);
  renderProtocolOverview();
  renderMarkets();
  renderHowItWorks();
  renderPortfolio();
  if (state.walletConnected) {
    renderWalletDrawer();
  }
}

function renderProtocolOverview() {
  const metrics = document.getElementById("protocolOverviewMetrics");
  if (!metrics || !state.data || !state.data.dashboard) return;
  const { dashboard } = state.data;
  metrics.innerHTML = `
    <div class="metric-card">
      <span class="muted">TVL</span>
      <strong>${formatUsd(dashboard.tvl)}</strong>
    </div>
    <div class="metric-card">
      <span class="muted">Markets</span>
      <strong>${dashboard.markets}</strong>
    </div>
    <div class="metric-card">
      <span class="muted">Routing protocols</span>
      <strong>${dashboard.protocols}</strong>
    </div>
    <div class="metric-card">
      <span class="muted">Avg borrow APR</span>
      <strong>${(dashboard.avgBorrowApr * 100).toFixed(2)}%</strong>
    </div>
    <div class="metric-card">
      <span class="muted">Avg supply APR</span>
      <strong>${(dashboard.avgSupplyApr * 100).toFixed(2)}%</strong>
    </div>
  `;
}

function renderHowItWorks() {
  const stepsContainer = document.getElementById("howItWorks");
  if (!stepsContainer || !state.data || !state.data.howItWorks) return;
  stepsContainer.innerHTML = state.data.howItWorks
    .map(
      (step, index) => `
        <div class="step-card">
          <p class="eyebrow">Step ${index + 1}</p>
          <h3>${step.title}</h3>
          <p class="muted">${step.copy}</p>
        </div>
      `
    )
    .join("");
}

function renderMarkets() {
  renderSupplyTable();
  renderBorrowTable();
}

function renderSupplyTable() {
  const container = document.getElementById("supplyMarket");
  if (!container || !state.data || !state.data.markets) return;
  const { supply } = state.data.markets;
  const rows = supply
    .map((asset) => {
      const position = state.supplyPositions.find((pos) => pos.symbol === asset.symbol);
      const toggleClasses = ["toggle"];
      if (position?.collateralEnabled) toggleClasses.push("active");
      const toggleDisabled = !position;
      const walletBalance = getWalletBalance(asset.symbol);
      const hasDeposit = (position?.amount || 0) > 0;
      return `
        <tr>
          <td>
            <div class="asset-cell">
              <img src="${asset.icon}" alt="${asset.symbol}" class="asset-icon" />
              <div>
                <strong>${asset.symbol}</strong>
                <div class="muted">${asset.name}</div>
              </div>
            </div>
          </td>
          <td>${(asset.apr * 100).toFixed(2)}%</td>
          <td>${formatUsd(asset.liquidity)}</td>
          <td>${walletBalance.toFixed(4)}</td>
          <td>
            <button
              class="${toggleClasses.join(" ")}"
              ${toggleDisabled ? "data-disabled='true'" : ""}
              data-toggle-collateral="${asset.symbol}"
              title="${toggleDisabled ? "Deposit first" : "Toggle collateral"}"
            ></button>
          </td>
          <td class="action-cell">
            ${hasDeposit ? `
              <button class="button ghost" data-withdraw="${asset.symbol}" style="margin-right: 8px;">Withdraw</button>
            ` : ""}
            <button class="button primary" data-deposit="${asset.symbol}">
              ${state.walletConnected ? "Deposit" : "Connect wallet"}
            </button>
          </td>
        </tr>
      `;
    })
    .join("");

  container.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Asset</th>
          <th>Supply APR</th>
          <th>Liquidity</th>
          <th>Balance</th>
          <th>Collateral</th>
          <th>Action</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;

  container.querySelectorAll("[data-deposit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!state.walletConnected) return connectWallet();
      const symbol = btn.dataset.deposit;
      openDepositModal(symbol);
    });
  });

  container.querySelectorAll("[data-withdraw]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!state.walletConnected) return connectWallet();
      const symbol = btn.dataset.withdraw;
      handleWithdraw(symbol);
    });
  });

  container.querySelectorAll("[data-toggle-collateral]").forEach((toggle) => {
    toggle.addEventListener("click", () => {
      if (toggle.dataset.disabled) return;
      const symbol = toggle.dataset.toggleCollateral;
      const position = state.supplyPositions.find((pos) => pos.symbol === symbol);
      if (!position) return;
      position.collateralEnabled = !position.collateralEnabled;
      persistSupplyPositions();
      renderAll();
    });
  });
}

function renderBorrowTable() {
  const container = document.getElementById("borrowMarket");
  const note = document.getElementById("borrowDisabledNote");
  if (!container || !state.data || !state.data.markets) return;
  const { borrow } = state.data.markets;
  const hasCollateral = getTotalCollateralUsd() > 0;
  note.textContent = hasCollateral
    ? ""
    : "Enable collateral on at least one supplied asset to unlock borrow markets.";
  note.classList.toggle("hidden", hasCollateral);

  const rows = borrow
    .map((asset) => {
      const disabled = !hasCollateral || !state.walletConnected;
      const label = !state.walletConnected ? "Connect wallet" : disabled ? "Collateral required" : "Borrow";
      const position = state.borrowPositions.find((pos) => pos.symbol === asset.symbol);
      const myBorrow = position?.totalAmount || position?.amount || 0;
      return `
        <tr>
          <td>
            <div class="asset-cell">
              <img src="${asset.icon}" alt="${asset.symbol}" class="asset-icon" />
              <div>
                <strong>${asset.symbol}</strong>
                <div class="muted">${asset.name}</div>
              </div>
            </div>
          </td>
          <td>${(asset.apr * 100).toFixed(2)}%</td>
          <td>${formatUsd(asset.available)}</td>
          <td>${myBorrow > 0 ? `${myBorrow.toFixed(4)} ${asset.symbol}` : "—"}</td>
          <td class="action-cell">
            ${
              myBorrow > 0
                ? `<button class="button ghost" data-repay="${asset.symbol}" style="margin-right:8px;">Repay</button>`
                : ""
            }
            <button class="button primary" data-borrow="${asset.symbol}" ${disabled ? "data-disabled='true'" : ""}>
              ${label}
            </button>
          </td>
        </tr>
      `;
    })
    .join("");

  container.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Asset</th>
          <th>Borrow APR</th>
          <th>Available</th>
          <th>My borrow</th>
          <th>Action</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;

  container.querySelectorAll("[data-borrow]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!state.walletConnected) return connectWallet();
      if (btn.dataset.disabled) return;
      openBorrowModal(btn.dataset.borrow);
    });
  });

  container.querySelectorAll("[data-repay]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!state.walletConnected) return connectWallet();
      openRepayModal(btn.dataset.repay);
    });
  });
}

function renderPortfolio() {
  const summary = document.getElementById("portfolioSummary");
  const supplyList = document.getElementById("portfolioSupply");
  const borrowList = document.getElementById("portfolioBorrow");
  const supplyCount = document.getElementById("supplyCount");
  const borrowCount = document.getElementById("borrowCount");

  if (!summary || !supplyList || !borrowList || !supplyCount || !borrowCount) return;
  if (!state.data) return;

  if (!state.walletConnected) {
    summary.innerHTML = `<p class="muted">Connect a wallet to view live positions.</p>`;
    supplyList.innerHTML = "";
    borrowList.innerHTML = "";
    supplyCount.textContent = "0 assets";
    borrowCount.textContent = "0 assets";
    return;
  }

  const totalSuppliedUsd = getTotalSuppliedUsd();
  const totalBorrowUsd = getTotalBorrowUsd();
  const hf = computeHealthFactor(getTotalCollateralUsd(), totalBorrowUsd);
  const netApy = computeNetApy();

  summary.innerHTML = `
    <div class="summary-card">
      <span class="muted">Total supplied</span>
      <strong>${formatUsd(totalSuppliedUsd)}</strong>
    </div>
    <div class="summary-card">
      <span class="muted">Total borrowed</span>
      <strong>${formatUsd(totalBorrowUsd)}</strong>
    </div>
    <div class="summary-card">
      <span class="muted">Health factor</span>
      <strong>${hf === Infinity ? "∞" : hf.toFixed(2)}</strong>
    </div>
    <div class="summary-card">
      <span class="muted">Net APY</span>
      <strong>${isNaN(netApy) || !isFinite(netApy) ? "0.00" : (netApy * 100).toFixed(2)}%</strong>
    </div>
  `;

  supplyCount.textContent = `${state.supplyPositions.length} assets`;
  supplyList.innerHTML = state.supplyPositions
    .map(
      (pos) => {
        const assetMeta = getAssetMeta(pos.symbol);
        const assetIcon = assetMeta?.icon || TOKEN_PLACEHOLDER_ICON;
        return `
        <article class="portfolio-card">
          <header>
            <div style="display: flex; align-items: center; gap: 12px;">
              <img src="${assetIcon}" alt="${pos.symbol}" style="width: 32px; height: 32px; border-radius: 8px; border: 1px solid var(--border);" />
              <div>
                <strong>${pos.symbol}</strong>
                <div class="muted">${pos.name}</div>
              </div>
            </div>
            <div class="pill">${(pos.apr * 100).toFixed(2)}%</div>
          </header>
          <p><strong>${pos.amount.toFixed(4)} ${pos.symbol}</strong> · ${formatUsd(
        pos.amount * getAssetMeta(pos.symbol).priceUsd
      )}</p>
          <p class="muted">Collateral: ${pos.collateralEnabled ? "Enabled" : "Off"}</p>
          <div class="card-actions">
            <button class="button ghost" data-withdraw="${pos.symbol}" ${pos.amount <= 0 ? "disabled" : ""}>
              Withdraw
            </button>
          </div>
        </article>
      `;
      }
    )
    .join("");

  // Aggregate borrow positions by symbol
  const aggregatedBorrows = {};
  state.borrowPositions.forEach((pos) => {
    const symbol = pos.symbol;
    if (!aggregatedBorrows[symbol]) {
      aggregatedBorrows[symbol] = {
        symbol,
        totalAmount: pos.totalAmount || pos.amount || 0,
        apr: pos.apr || 0,
        history: pos.history || (pos.amount ? [{ id: "legacy", amount: pos.amount, route: pos.route || [] }] : []),
      };
    } else {
      aggregatedBorrows[symbol].totalAmount += pos.totalAmount || pos.amount || 0;
      if (pos.history) {
        aggregatedBorrows[symbol].history.push(...pos.history);
      } else if (pos.amount) {
        aggregatedBorrows[symbol].history.push({ id: "legacy", amount: pos.amount, route: pos.route || [] });
      }
    }
  });
  
  const borrowCards = Object.values(aggregatedBorrows).filter((pos) => pos.totalAmount > 0);
  borrowCount.textContent = `${borrowCards.length} assets`;
  
  borrowList.innerHTML = borrowCards
    .map(
      (pos) => {
        const assetMeta = getAssetMeta(pos.symbol);
        const totalUsd = pos.totalAmount * (assetMeta?.priceUsd || 1);
        const aggregatedRoute = aggregateBorrowRoute(pos);
        const weightedApr = calculateWeightedApr(pos, aggregatedRoute);
        const hf = computeHealthFactor(getTotalCollateralUsd(), getTotalBorrowUsd());
        
        // Color legend
        const colorLegend = aggregatedRoute.map((slice, idx) => {
          const protocol = getProtocolMeta(slice.protocol);
          const protocolName = protocol?.name || slice.protocol;
          const color = routeColor(idx);
          return `<span style="display: inline-flex; align-items: center; gap: 4px; margin-right: 12px; font-size: 0.85rem;">
            <span style="display: inline-block; width: 12px; height: 12px; background: ${color}; border-radius: 2px;"></span>
            ${protocolName}
          </span>`;
        }).join("");
        
        const assetIcon = assetMeta?.icon || TOKEN_PLACEHOLDER_ICON;
        return `
        <article class="portfolio-card" style="cursor: pointer;" data-borrow-details="${pos.symbol}">
          <header>
            <div style="display: flex; align-items: center; gap: 12px; flex: 1;">
              <img src="${assetIcon}" alt="${pos.symbol}" style="width: 32px; height: 32px; border-radius: 8px; border: 1px solid var(--border);" />
              <div>
                <strong>${pos.symbol} Borrowed</strong>
                <div class="muted">Total debt</div>
              </div>
            </div>
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <div class="pill" style="font-size: 0.85rem;">${(weightedApr * 100).toFixed(2)}% APR</div>
              <div class="pill" style="font-size: 0.85rem;">HF ${hf === Infinity ? "∞" : hf.toFixed(2)}</div>
            </div>
          </header>
          <p style="margin: 12px 0;"><strong>${pos.totalAmount.toFixed(2)} ${pos.symbol}</strong> · ${formatUsd(totalUsd)}</p>
          
          <div style="margin: 16px 0;">
            <div class="rail" style="height: 4px; margin-bottom: 8px;">
              ${aggregatedRoute
                .map(
                  (slice, idx) =>
                    `<span style="width:${slice.pct}%; background:${routeColor(idx)}"></span>`
                )
                .join("")}
            </div>
            <div style="font-size: 0.85rem; color: var(--muted);">
              ${colorLegend}
            </div>
          </div>
          
          <div class="card-actions" style="margin-top: 16px;">
            <button class="button ghost" data-about="${pos.symbol}">
              About
            </button>
            <button class="button ghost" data-repay="${pos.symbol}" ${pos.totalAmount <= 0 ? "disabled" : ""}>
              Repay
            </button>
          </div>
        </article>
      `;
      }
    )
    .join("");
  
  // Add click handlers for borrow cards
  borrowList.querySelectorAll("[data-borrow-details]").forEach((card) => {
    card.addEventListener("click", (e) => {
      if (e.target.closest("button")) return;
      const symbol = card.dataset.borrowDetails;
      openBorrowDetailsModal(symbol);
    });
  });

  // Add click handlers for About buttons
  borrowList.querySelectorAll("[data-about]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const symbol = btn.dataset.about;
      openBorrowDetailsModal(symbol);
    });
  });

  supplyList.querySelectorAll("[data-withdraw]").forEach((btn) => {
    btn.addEventListener("click", () => {
      handleWithdraw(btn.dataset.withdraw);
    });
  });

  borrowList.querySelectorAll("[data-repay]").forEach((btn) => {
    btn.addEventListener("click", () => {
      openRepayModal(btn.dataset.repay);
    });
  });
}

function openDepositModal(symbol) {
  const asset = getAssetMeta(symbol);
  if (!asset) return;
  const modal = document.getElementById("depositModal");
  document.getElementById("depositAssetTitle").textContent = `Deposit ${asset.symbol}`;
  const balance = getWalletBalance(symbol);
  document.getElementById(
    "depositBalance"
  ).textContent = `Wallet balance: ${balance.toFixed(4)} ${asset.symbol}`;
  document.getElementById("depositAmount").value = "";
  document.getElementById("depositConversion").textContent = "";
  document.getElementById("depositUnitAsset").classList.add("active");
  document.getElementById("depositUnitUsd").classList.remove("active");
  const collateralCheckbox = document.getElementById("depositUseAsCollateral");
  if (collateralCheckbox) collateralCheckbox.checked = false;
  document.getElementById("depositUnitAsset").textContent = asset.symbol;
  document.getElementById("depositConfirm").dataset.asset = symbol;
  document.getElementById("depositStatus").textContent = "";
  openModal(modal);
}

function confirmDeposit() {
  const btn = document.getElementById("depositConfirm");
  const symbol = btn.dataset.asset;
  const unit = getCurrentUnit("deposit");
  let amount = Number(document.getElementById("depositAmount").value);
  const status = document.getElementById("depositStatus");
  if (!symbol || !Number.isFinite(amount) || amount <= 0) {
    status.textContent = "Enter a valid amount.";
    return;
  }
  const assetMeta = getAssetMeta(symbol);
  const price = assetMeta?.priceUsd || 1;
  if (unit === "usd") {
    amount = amount / price;
  }
  const balance = getWalletBalance(symbol);
  if (amount > balance) {
    status.textContent = "Insufficient wallet balance.";
    return;
  }
  updateWalletBalance(symbol, balance - amount);
  if (!assetMeta || !state.data) return;

  const useAsCollateral = document.getElementById("depositUseAsCollateral")?.checked || false;

  let position = state.supplyPositions.find((pos) => pos.symbol === symbol);
  if (!position) {
    position = {
      symbol,
      name: assetMeta.name,
      apr: state.data.markets?.supply?.find((m) => m.symbol === symbol)?.apr || 0,
      amount: 0,
      collateralEnabled: false,
    };
    state.supplyPositions.push(position);
  }
  position.amount += amount;
  position.collateralEnabled = useAsCollateral || position.collateralEnabled;
  persistSupplyPositions();
  persistWallet();
  status.textContent = `Deposited ${amount.toFixed(4)} ${symbol}.`;
  setTimeout(() => {
    closeDepositModal();
    renderAll();
  }, 800);
}

function handleWithdraw(symbol) {
  const position = state.supplyPositions.find((pos) => pos.symbol === symbol);
  if (!position || position.amount <= 0) return;

  const totalBorrow = getTotalBorrowUsd();
  if (position.collateralEnabled && totalBorrow > 0) {
    window.alert("Repay active borrows before withdrawing collateral.");
    return;
  }

  const amount = position.amount;
  updateWalletBalance(symbol, getWalletBalance(symbol) + amount);
  position.amount = 0;
  position.collateralEnabled = false;
  state.supplyPositions = state.supplyPositions.filter((pos) => pos.amount > 0);
  persistSupplyPositions();
  persistWallet();
  renderAll();
}

function openBorrowModal(symbol) {
  if (!state.data || !state.data.markets) return;
  const asset = state.data.markets.borrow.find((entry) => entry.symbol === symbol);
  if (!asset) return;
  if (getTotalCollateralUsd() === 0) return;
  document.getElementById("borrowAssetTitle").textContent = `Borrow ${asset.symbol}`;
  document.getElementById("borrowAmountInput").value = "";
  document.getElementById("borrowConversion").textContent = "";
  document.getElementById("borrowUnitAsset").classList.add("active");
  document.getElementById("borrowUnitAsset").textContent = asset.symbol;
  document.getElementById("borrowUnitUsd").classList.remove("active");
  document.getElementById("borrowConfirm").dataset.asset = asset.symbol;
  document.getElementById("borrowStatus").textContent = "";
  renderBorrowCollateralInfo();
  renderBorrowRoute();
  openModal(document.getElementById("borrowModal"));
  const input = document.getElementById("borrowAmountInput");
  input.oninput = () => {
    updateConversion("borrow", "borrowConfirm", "borrowAmountInput", "borrowConversion");
    renderBorrowRoute();
  };
}

function renderBorrowCollateralInfo() {
  const container = document.getElementById("borrowCollateralInfo");
  const totalCollateral = getTotalCollateralUsd();
  const borrowPower = totalCollateral * 0.6 - getTotalBorrowUsd();
  container.innerHTML = `
    <div>
      <span class="muted">Collateral value</span>
      <h3>${formatUsd(totalCollateral)}</h3>
    </div>
    <div>
      <span class="muted">Borrow power</span>
      <h3>${borrowPower <= 0 ? formatUsd(0) : formatUsd(borrowPower)}</h3>
    </div>
  `;
}

function renderBorrowRoute() {
  const unit = getCurrentUnit("borrow");
  let amount = Number(document.getElementById("borrowAmountInput").value) || 0;
  const btn = document.getElementById("borrowConfirm");
  const symbol = btn?.dataset.asset || "USDC";
  const assetMeta = getAssetMeta(symbol);
  const price = assetMeta?.priceUsd || 1;

  if (unit === "usd") {
    amount = amount / price;
  }

  const routeBox = document.getElementById("borrowRouteList");
  const hfPill = document.getElementById("borrowHfPill");
  const hfValue = document.getElementById("borrowHfValue");
  const hfBreakdown = document.getElementById("borrowHfBreakdown");

  if (borrowRouteTimer) {
    clearTimeout(borrowRouteTimer);
    borrowRouteTimer = null;
  }

  if (amount <= 0) {
    routeBox.innerHTML = `<p class="muted">Enter an amount to preview routing.</p>`;
    hfValue.textContent = "—";
    hfBreakdown.innerHTML = "";
    hfPill.classList.remove("green", "yellow", "red");
    return;
  }
  routeBox.innerHTML = `<div class="route-loading"><span class="spinner"></span>Calculating routing…</div>`;
  hfValue.textContent = "—";
  hfBreakdown.innerHTML = "";
  hfPill.classList.remove("green", "yellow", "red");

  const currentAmount = amount;

  borrowRouteTimer = setTimeout(() => {
    const route = resolveRoute(currentAmount);
    routeBox.innerHTML = route.breakdown
      .map((slice, idx) => {
        const protocol = getProtocolMeta(slice.protocol);
        const icon = protocol?.icon || PROTOCOL_PLACEHOLDER_ICON;
        const name = protocol?.name || slice.protocol;
        return `
          <div class="route-row">
            <div class="protocol-chip">
              <img src="${icon}" alt="${name}" />
              <strong>${name}</strong>
            </div>
            <div class="route-bar"><span style="width:${slice.pct}%; background:${routeColor(
              idx
            )}"></span></div>
            <span>${slice.pct}%</span>
          </div>
        `;
      })
      .join("");

    const newBorrowTotal = getTotalBorrowUsd() + currentAmount * price;
    const hf = computeHealthFactor(getTotalCollateralUsd(), newBorrowTotal);
    const hfLabel = hf === Infinity ? "∞" : hf.toFixed(2);
    hfValue.textContent = hfLabel;
    hfPill.classList.remove("green", "yellow", "red");
    if (hf >= 2.5) hfPill.classList.add("green");
    else if (hf >= 1.5) hfPill.classList.add("yellow");
    else hfPill.classList.add("red");
    hfBreakdown.innerHTML = route.breakdown
      .map((slice) => {
        const protocol = getProtocolMeta(slice.protocol);
        const name = protocol?.name || slice.protocol;
        return `<div><span>${name}</span><strong>${hfLabel}</strong></div>`;
      })
      .join("");
  }, 300);
}

function confirmBorrow() {
  const symbol = document.getElementById("borrowConfirm").dataset.asset;
  const unit = getCurrentUnit("borrow");
  let amount = Number(document.getElementById("borrowAmountInput").value);
  const status = document.getElementById("borrowStatus");
  if (!symbol || !Number.isFinite(amount) || amount <= 0) {
    status.textContent = "Enter a valid borrow amount.";
    return;
  }
  const assetMeta = getAssetMeta(symbol);
  const price = assetMeta?.priceUsd || 1;
  if (unit === "usd") {
    amount = amount / price;
  }
  const borrowPower = getTotalCollateralUsd() * 0.6 - getTotalBorrowUsd();
  if (amount * price > borrowPower + 1e-6) {
    status.textContent = "Amount exceeds borrow power.";
    return;
  }
  const route = resolveRoute(amount);
  const apr = state.data?.markets?.borrow?.find((m) => m.symbol === symbol)?.apr || 0;
  
  // Store each borrow as a separate historical entry
  const borrowEntry = {
    id: Date.now().toString(),
    symbol,
    amount,
    apr,
    route: route.breakdown,
    timestamp: Date.now(),
  };
  
  // Find or create aggregated position
  let aggregated = state.borrowPositions.find((pos) => pos.symbol === symbol);
  if (!aggregated) {
    aggregated = {
      symbol,
      totalAmount: 0,
      apr,
      history: [],
    };
    state.borrowPositions.push(aggregated);
  }
  
  // Add to history and update total
  aggregated.history.push(borrowEntry);
  aggregated.totalAmount += amount;
  aggregated.apr = apr; // Use latest APR
  
  persistBorrowPositions();
  updateWalletBalance(symbol, getWalletBalance(symbol) + amount);
  persistWallet();
  status.textContent = `Borrowed ${amount.toFixed(2)} ${symbol}.`;
  setTimeout(() => {
    closeBorrowModal();
    renderAll();
  }, 800);
}

function openRepayModal(symbol) {
  // Find aggregated position
  const aggregated = state.borrowPositions.find((pos) => pos.symbol === symbol);
  if (!aggregated) return;
  const modal = document.getElementById("repayModal");
  if (!modal) return;
  const assetMeta = getAssetMeta(symbol);
  const totalAmount = aggregated.totalAmount || aggregated.amount || 0;
  const debtUsd = totalAmount * (assetMeta?.priceUsd || 1);
  document.getElementById("repayAssetTitle").textContent = `Repay ${symbol}`;
  document.getElementById("repayCurrentDebt").textContent = `${totalAmount.toFixed(4)} ${symbol} (${formatUsd(debtUsd)})`;
  document.getElementById("repayAmount").value = "";
  document.getElementById("repayConversion").textContent = "";
  document.getElementById("repayRemaining").textContent = "";
  document.getElementById("repayUnitAsset").classList.add("active");
  document.getElementById("repayUnitUsd").classList.remove("active");
  document.getElementById("repayConfirm").dataset.borrowSymbol = symbol;
  document.getElementById("repayStatus").textContent = "";
  populateRepayAssets(symbol);
  
  // Setup Max button
  const maxBtn = document.getElementById("repayMax");
  if (maxBtn) {
    maxBtn.onclick = () => {
      const select = document.getElementById("repayFromAsset");
      if (!select || !select.value) return;
      const [repaySymbol, source] = select.value.split(":");
      const available = source === "wallet" 
        ? getWalletBalance(repaySymbol)
        : getSupplyAmount(repaySymbol);
      const repayMeta = getAssetMeta(repaySymbol);
      const borrowMeta = getAssetMeta(symbol);
      const repayPrice = repayMeta?.priceUsd || 1;
      const borrowPrice = borrowMeta?.priceUsd || 1;
      const totalDebt = aggregated.totalAmount || aggregated.amount || 0;
      const debtUsd = totalDebt * borrowPrice;
      const availableUsd = available * repayPrice;
      
      // If available is enough to cover full debt, use debt amount
      // Otherwise use available amount
      let maxAmount;
      if (availableUsd >= debtUsd) {
        // Enough to pay full debt - convert debt to repay asset
        maxAmount = debtUsd / repayPrice;
      } else {
        // Not enough - use all available
        maxAmount = available;
      }
      
      document.getElementById("repayAmount").value = maxAmount.toFixed(6);
      updateConversion("repay", "repayFromAsset", "repayAmount", "repayConversion");
    };
  }
  
  // Setup input handler
  const amountInput = document.getElementById("repayAmount");
  if (amountInput) {
    amountInput.oninput = () => {
      updateConversion("repay", "repayFromAsset", "repayAmount", "repayConversion");
    };
  }
  
  openModal(modal);
}

function populateRepayAssets(preferredSymbol) {
  const input = document.getElementById("repayFromAsset");
  const menu = document.getElementById("repayAssetMenu");
  const label = document.getElementById("repayAssetLabel");
  const icon = document.getElementById("repayAssetIcon");
  const dropdown = document.querySelector("[data-dropdown='repay']");
  const confirmBtn = document.getElementById("repayConfirm");
  if (!input || !menu || !label || !icon || !confirmBtn) return;
  closeAllDropdowns();

  const options = [];
  if (state.wallet) {
    Object.entries(state.wallet.balances || {}).forEach(([symbol, amount]) => {
      if (amount > 0) {
        options.push({
          symbol,
          source: "wallet",
          amount,
          description: `Wallet · ${amount.toFixed(4)}`,
          icon: getAssetMeta(symbol)?.icon || TOKEN_PLACEHOLDER_ICON,
        });
      }
    });
  }
  state.supplyPositions.forEach((pos) => {
    if (pos.amount > 0) {
      options.push({
        symbol: pos.symbol,
        source: "supply",
        amount: pos.amount,
        description: `Collateral · ${pos.amount.toFixed(4)}`,
        icon: getAssetMeta(pos.symbol)?.icon || TOKEN_PLACEHOLDER_ICON,
      });
    }
  });

  menu.innerHTML = "";

  if (!options.length) {
    dropdown?.classList.add("disabled");
    confirmBtn.disabled = true;
    label.textContent = "No assets available";
    icon.src = TOKEN_PLACEHOLDER_ICON;
    input.value = "";
    return;
  }

  dropdown?.classList.remove("disabled");
  confirmBtn.disabled = false;

  const selectOption = (opt, fire = false) => {
    input.value = `${opt.symbol}:${opt.source}`;
    label.textContent = `${opt.symbol} · ${opt.source === "wallet" ? "Wallet" : "Collateral"}`;
    icon.src = opt.icon;
    icon.alt = opt.symbol;
    document.getElementById("repayUnitAsset").textContent = opt.symbol;
    if (fire) {
      updateConversion("repay", "repayFromAsset", "repayAmount", "repayConversion");
    }
  };

  options.forEach((opt) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "dropdown-option";
    btn.innerHTML = `
      <img src="${opt.icon}" alt="${opt.symbol}" />
      <div>
        <strong>${opt.symbol}</strong>
        <small>${opt.description}</small>
      </div>
    `;
    btn.addEventListener("click", () => {
      selectOption(opt, true);
      closeAllDropdowns();
    });
    menu.appendChild(btn);
  });

  const preferred =
    options.find((opt) => opt.symbol === preferredSymbol && opt.source === "wallet") ||
    options.find((opt) => opt.symbol === preferredSymbol) ||
    options[0];

  selectOption(preferred, false);
  updateConversion("repay", "repayFromAsset", "repayAmount", "repayConversion");
}

function confirmRepay() {
  const borrowSymbol = document.getElementById("repayConfirm").dataset.borrowSymbol;
  const selection = document.getElementById("repayFromAsset");
  const status = document.getElementById("repayStatus");
  if (!borrowSymbol) {
    status.textContent = "Borrow position not found.";
    return;
  }
  if (!selection || !selection.value) {
    status.textContent = "No assets available for repayment.";
    return;
  }
  const [repaySymbol, source] = selection.value.split(":");
  const unit = getCurrentUnit("repay");
  let amount = Number(document.getElementById("repayAmount").value);
  if (!Number.isFinite(amount) || amount <= 0) {
    status.textContent = "Enter a valid amount.";
    return;
  }
  const repayMeta = getAssetMeta(repaySymbol);
  const borrowMeta = getAssetMeta(borrowSymbol);
  if (!repayMeta || !borrowMeta) {
    status.textContent = "Asset metadata missing.";
    return;
  }
  if (unit === "usd") {
    amount = amount / (repayMeta.priceUsd || 1);
  }
  const available =
    source === "wallet"
      ? getWalletBalance(repaySymbol)
      : getSupplyAmount(repaySymbol);
  if (amount > available + 1e-9) {
    status.textContent = "Insufficient balance for selected asset.";
    return;
  }
  const position = state.borrowPositions.find((pos) => pos.symbol === borrowSymbol);
  if (!position) {
    status.textContent = "Borrow position not found.";
    return;
  }
  const repayPrice = repayMeta.priceUsd || 1;
  const borrowPrice = borrowMeta.priceUsd || 1;
  const repayUsd = amount * repayPrice;
  const totalDebt = position.totalAmount || position.amount || 0;
  const borrowDelta = Math.min(totalDebt, repayUsd / borrowPrice);
  if (borrowDelta <= 0) {
    status.textContent = "Enter a valid amount.";
    return;
  }
  const usedRepayAmount = (borrowDelta * borrowPrice) / repayPrice;

  if (source === "wallet") {
    updateWalletBalance(repaySymbol, available - usedRepayAmount);
  } else {
    reduceSupplyAmount(repaySymbol, usedRepayAmount);
  }

  // Reduce from total and remove from history (FIFO)
  position.totalAmount = (position.totalAmount || position.amount || 0) - borrowDelta;
  let remaining = borrowDelta;
  if (position.history && position.history.length > 0) {
    position.history = position.history.filter((entry) => {
      if (remaining <= 0) return true;
      if (entry.amount <= remaining) {
        remaining -= entry.amount;
        return false;
      } else {
        entry.amount -= remaining;
        remaining = 0;
        return true;
      }
    });
  } else {
    // Legacy support
    position.amount = (position.amount || 0) - borrowDelta;
  }
  
  if (position.totalAmount <= 1e-6 && (!position.amount || position.amount <= 1e-6)) {
    state.borrowPositions = state.borrowPositions.filter((pos) => {
      const total = pos.totalAmount || pos.amount || 0;
      return total > 1e-6;
    });
  }

  persistWallet();
  persistSupplyPositions();
  persistBorrowPositions();
  status.textContent = `Repaid ${borrowDelta.toFixed(4)} ${borrowSymbol}.`;
  setTimeout(() => {
    closeRepayModal();
    renderAll();
  }, 800);
}
function resolveRoute(amount) {
  if (!state.data || !state.data.routePresets) return { breakdown: [] };
  const presets = state.data.routePresets.borrow;
  const thresholds = Object.keys(presets)
    .map(Number)
    .sort((a, b) => a - b);
  let threshold = thresholds[0];
  thresholds.forEach((t) => {
    if (amount >= t) threshold = t;
  });
  return { breakdown: presets[String(threshold)], threshold };
}

function getTotalSuppliedUsd() {
  return state.supplyPositions.reduce(
    (sum, pos) => sum + pos.amount * getAssetMeta(pos.symbol).priceUsd,
    0
  );
}

function getTotalCollateralUsd() {
  return state.supplyPositions
    .filter((pos) => pos.collateralEnabled)
    .reduce((sum, pos) => sum + pos.amount * getAssetMeta(pos.symbol).priceUsd, 0);
}

function getTotalBorrowUsd() {
  return state.borrowPositions.reduce(
    (sum, pos) => sum + (pos.totalAmount || pos.amount || 0) * getAssetMeta(pos.symbol).priceUsd,
    0
  );
}

function aggregateBorrowRoute(position) {
  // If position has history, calculate optimized route for total amount
  // Otherwise use existing route
  if (position.history && position.history.length > 0) {
    const totalAmount = position.totalAmount || position.amount || 0;
    return resolveRoute(totalAmount).breakdown;
  }
  return position.route || position.aggregatedRoute || [];
}

function calculateWeightedApr(position, route) {
  if (!route || route.length === 0) return 0;
  const symbol = position.symbol;
  const market = state.data?.markets?.borrow?.find((m) => m.symbol === symbol);
  if (!market) return position.apr || 0;
  
  // Get APR for each protocol from route
  let totalWeighted = 0;
  route.forEach((slice) => {
    const protocol = getProtocolMeta(slice.protocol);
    // Use protocol-specific APR if available, otherwise use market APR
    const protocolApr = protocol?.borrowApy || market.apr || 0;
    totalWeighted += (slice.pct / 100) * protocolApr;
  });
  
  return totalWeighted;
}

function getProtocolApr(protocolId, symbol) {
  const protocol = getProtocolMeta(protocolId);
  if (protocol?.borrowApy !== undefined) return protocol.borrowApy;
  const market = state.data?.markets?.borrow?.find((m) => m.symbol === symbol);
  return market?.apr || 0;
}

function computeHealthFactor(collateralUsd, borrowUsd) {
  if (!borrowUsd) return Infinity;
  return (collateralUsd * 0.78) / borrowUsd;
}

function computeNetApy() {
  const totalSupplyUsd = getTotalSuppliedUsd();
  if (totalSupplyUsd === 0 && getTotalBorrowUsd() === 0) return 0;
  
  let supplyYield = 0;
  if (totalSupplyUsd > 0) {
    supplyYield = state.supplyPositions.reduce(
      (sum, pos) => sum + pos.amount * getAssetMeta(pos.symbol).priceUsd * pos.apr,
      0
    ) / totalSupplyUsd;
  }
  
  const totalBorrowUsd = getTotalBorrowUsd();
  let borrowCost = 0;
  if (totalBorrowUsd > 0) {
    borrowCost = state.borrowPositions.reduce(
      (sum, pos) => {
        const totalAmount = pos.totalAmount || pos.amount || 0;
        const weightedApr = calculateWeightedApr(pos, aggregateBorrowRoute(pos));
        return sum + totalAmount * getAssetMeta(pos.symbol).priceUsd * weightedApr;
      },
      0
    ) / totalBorrowUsd;
  }
  
  return supplyYield - borrowCost;
}

function openModal(modal) {
  modal.classList.remove("hidden");
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
}

function closeDepositModal() {
  closeModal(document.getElementById("depositModal"));
}

function closeBorrowModal() {
  closeModal(document.getElementById("borrowModal"));
}

function closeRepayModal() {
  closeModal(document.getElementById("repayModal"));
}

function openBorrowDetailsModal(symbol) {
  const aggregated = state.borrowPositions.find((pos) => pos.symbol === symbol);
  if (!aggregated) return;
  const modal = document.getElementById("borrowDetailsModal");
  if (!modal) return;
  
  const assetMeta = getAssetMeta(symbol);
  const totalAmount = aggregated.totalAmount || aggregated.amount || 0;
  const totalUsd = totalAmount * (assetMeta?.priceUsd || 1);
  const aggregatedRoute = aggregateBorrowRoute(aggregated);
  const weightedApr = calculateWeightedApr(aggregated, aggregatedRoute);
  const hf = computeHealthFactor(getTotalCollateralUsd(), getTotalBorrowUsd());
  
  // Get collateral info
  const collateralInfo = state.supplyPositions
    .filter((pos) => pos.collateralEnabled && pos.amount > 0)
    .map((pos) => `${pos.amount.toFixed(2)} ${pos.symbol}`)
    .join(", ") || "None";
  
  document.getElementById("borrowDetailsTitle").textContent = `Borrow ${symbol} — Summary`;
  
  // Summary section
  const summaryEl = document.getElementById("borrowDetailsSummary");
  
  // Color legend for route
  const routeLegend = aggregatedRoute.map((slice, idx) => {
    const protocol = getProtocolMeta(slice.protocol);
    const protocolName = protocol?.name || slice.protocol;
    const color = routeColor(idx);
    return `<span style="display: inline-flex; align-items: center; gap: 6px; margin-right: 16px; font-size: 0.85rem;">
      <span style="display: inline-block; width: 16px; height: 16px; background: ${color}; border-radius: 3px;"></span>
      ${protocolName} (${slice.pct}%)
    </span>`;
  }).join("");
  
  summaryEl.innerHTML = `
    <div style="background: rgba(255, 255, 255, 0.04); border-radius: 12px; padding: 16px; border: 1px solid var(--border); margin-bottom: 24px;">
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 16px;">
        <div>
          <div class="muted" style="font-size: 0.85rem; margin-bottom: 4px;">Total debt</div>
          <strong style="font-size: 1.1rem;">${totalAmount.toFixed(2)} ${symbol}</strong>
          <div class="muted" style="font-size: 0.9rem; margin-top: 2px;">${formatUsd(totalUsd)}</div>
        </div>
        <div>
          <div class="muted" style="font-size: 0.85rem; margin-bottom: 4px;">Weighted APR</div>
          <strong style="font-size: 1.1rem; color: var(--accent);">${(weightedApr * 100).toFixed(2)}%</strong>
        </div>
      </div>
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 16px;">
        <div>
          <div class="muted" style="font-size: 0.85rem; margin-bottom: 4px;">Health Factor</div>
          <strong style="font-size: 1.1rem;">${hf === Infinity ? "∞" : hf.toFixed(2)}</strong>
        </div>
        <div>
          <div class="muted" style="font-size: 0.85rem; margin-bottom: 4px;">Collateral used</div>
          <strong style="font-size: 1.1rem;">${collateralInfo}</strong>
        </div>
      </div>
      <div style="margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--border);">
        <div style="margin-bottom: 12px;">
          <div class="rail" style="height: 8px; border-radius: 4px; overflow: hidden; margin-bottom: 8px;">
            ${aggregatedRoute
              .map(
                (slice, idx) =>
                  `<span style="width:${slice.pct}%; background:${routeColor(idx)}; display: inline-block; height: 100%;"></span>`
              )
              .join("")}
          </div>
          <div style="font-size: 0.85rem; color: var(--muted); display: flex; flex-wrap: wrap;">
            ${routeLegend}
          </div>
        </div>
        <button class="button primary" data-repay="${symbol}" style="width: 100%;">Repay</button>
      </div>
    </div>
    
    <div style="margin-bottom: 24px; border: 1px solid var(--border); border-radius: 12px; padding: 12px; background: rgba(255, 255, 255, 0.02);">
      <div class="accordion-header" style="display: flex; justify-content: space-between; align-items: center; cursor: pointer; margin-bottom: 0;" data-accordion-toggle="protocol-breakdown">
        <h4 style="margin: 0; font-size: 1rem; font-weight: 600;">Protocol Breakdown</h4>
        <span style="color: var(--muted); font-size: 0.9rem;" id="protocol-breakdown-arrow">▼</span>
      </div>
      <div class="accordion-content" id="accordion-protocol-breakdown" style="display: block; margin-top: 16px;">
        <div style="overflow-x: auto;">
          <table style="width: 100%; border-collapse: collapse;">
            <thead>
              <tr style="border-bottom: 1px solid var(--border);">
                <th style="text-align: left; padding: 12px 0; font-weight: 600; color: var(--muted); font-size: 0.9rem;">Protocol</th>
                <th style="text-align: right; padding: 12px 0; font-weight: 600; color: var(--muted); font-size: 0.9rem;">Amount</th>
                <th style="text-align: right; padding: 12px 0; font-weight: 600; color: var(--muted); font-size: 0.9rem;">Allocation</th>
                <th style="text-align: right; padding: 12px 0; font-weight: 600; color: var(--muted); font-size: 0.9rem;">APR</th>
              </tr>
            </thead>
            <tbody>
              ${aggregatedRoute.map((slice, idx) => {
                const protocol = getProtocolMeta(slice.protocol);
                const protocolName = protocol?.name || slice.protocol;
                const protocolIcon = protocol?.icon || PROTOCOL_PLACEHOLDER_ICON;
                const amount = (totalAmount * slice.pct) / 100;
                const protocolApr = getProtocolApr(slice.protocol, symbol);
                
                return `
                  <tr style="border-bottom: 1px solid var(--border);">
                    <td style="padding: 12px 0;">
                      <div style="display: flex; align-items: center; gap: 10px;">
                        <img src="${protocolIcon}" alt="${protocolName}" style="width: 24px; height: 24px; border-radius: 4px;" />
                        <span style="font-weight: 500;">${protocolName}</span>
                      </div>
                    </td>
                    <td style="text-align: right; padding: 12px 0;">
                      <strong>${amount.toFixed(2)} ${symbol}</strong>
                    </td>
                    <td style="text-align: right; padding: 12px 0; color: var(--muted);">
                      ${slice.pct}%
                    </td>
                    <td style="text-align: right; padding: 12px 0;">
                      ${(protocolApr * 100).toFixed(2)}%
                    </td>
                  </tr>
                `;
              }).join("")}
            </tbody>
            <tfoot style="border-top: 2px solid var(--border);">
              <tr>
                <td style="padding: 12px 0; font-weight: 600;">Total APR (weighted)</td>
                <td style="text-align: right; padding: 12px 0; font-weight: 600;">${totalAmount.toFixed(2)} ${symbol}</td>
                <td style="text-align: right; padding: 12px 0; font-weight: 600;">100%</td>
                <td style="text-align: right; padding: 12px 0; font-weight: 600; color: var(--accent);">${(weightedApr * 100).toFixed(2)}%</td>
              </tr>
              <tr>
                <td colspan="2" style="padding: 8px 0; font-size: 0.85rem; color: var(--muted);">Protocols used: ${aggregatedRoute.length}</td>
                <td colspan="2" style="text-align: right; padding: 8px 0; font-size: 0.85rem; color: var(--muted);">Total Debt: ${totalAmount.toFixed(2)} ${symbol}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  `;
  
  // History section
  const historyEl = document.getElementById("borrowDetailsHistory");
  const history = aggregated.history || (aggregated.amount ? [{ id: "legacy", amount: aggregated.amount, route: aggregated.route || [] }] : []);
  
  if (history.length === 0) {
    historyEl.innerHTML = `<p class="muted">No borrow history</p>`;
  } else {
    historyEl.innerHTML = history.map((entry, idx) => {
        const entryDate = entry.timestamp ? new Date(entry.timestamp).toLocaleDateString() : "—";
        return `
          <div class="accordion-item" style="border: 1px solid var(--border); border-radius: 12px; padding: 12px; margin-bottom: 8px; background: rgba(255, 255, 255, 0.02);">
            <div class="accordion-header" style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;" data-accordion-toggle="${entry.id}">
              <div>
                <strong>Borrow #${idx + 1}</strong>
                <span class="muted" style="margin-left: 8px;">${entry.amount.toFixed(2)} ${symbol}</span>
              </div>
              <span style="color: var(--muted); font-size: 0.9rem;">▼</span>
            </div>
            <div class="accordion-content" id="accordion-${entry.id}" style="display: none; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--border);">
              <p style="margin-bottom: 8px;"><strong>Amount:</strong> ${entry.amount.toFixed(2)} ${symbol}</p>
              <p style="margin-bottom: 12px; font-size: 0.9rem; color: var(--muted);"><strong>Route at the moment:</strong></p>
              <div style="margin-left: 16px;">
                ${(entry.route || []).map((slice) => {
                  const protocol = getProtocolMeta(slice.protocol);
                  const protocolName = protocol?.name || slice.protocol;
                  const amount = (entry.amount * slice.pct) / 100;
                  return `<p style="margin: 4px 0; font-size: 0.9rem;">• ${protocolName}: ${slice.pct}% (${amount.toFixed(2)} ${symbol})</p>`;
                }).join("")}
              </div>
              <p style="margin-top: 12px; font-size: 0.85rem; color: var(--muted);"><strong>Date:</strong> ${entryDate}</p>
            </div>
          </div>
        `;
      }).join("");
    
    // Add accordion toggles for history
    historyEl.querySelectorAll("[data-accordion-toggle]").forEach((header) => {
      header.addEventListener("click", () => {
        const id = header.dataset.accordionToggle;
        const content = document.getElementById(`accordion-${id}`);
        const isOpen = content.style.display !== "none";
        content.style.display = isOpen ? "none" : "block";
        header.querySelector("span").textContent = isOpen ? "▼" : "▲";
      });
    });
  }
  
  // Add accordion toggle for Protocol Breakdown
  const protocolBreakdownHeader = summaryEl.querySelector("[data-accordion-toggle='protocol-breakdown']");
  if (protocolBreakdownHeader) {
    protocolBreakdownHeader.addEventListener("click", () => {
      const content = document.getElementById("accordion-protocol-breakdown");
      const arrow = document.getElementById("protocol-breakdown-arrow");
      const isOpen = content.style.display !== "none";
      content.style.display = isOpen ? "none" : "block";
      if (arrow) arrow.textContent = isOpen ? "▼" : "▲";
    });
  }
  
  // Add repay handler
  summaryEl.querySelector(`[data-repay="${symbol}"]`)?.addEventListener("click", (e) => {
    e.stopPropagation();
    closeBorrowDetailsModal();
    openRepayModal(symbol);
  });
  
  openModal(modal);
}

function closeBorrowDetailsModal() {
  closeModal(document.getElementById("borrowDetailsModal"));
}

function closeModal(modal) {
  if (!modal) return;
  modal.classList.remove("open");
  modal.classList.add("hidden");
  modal.setAttribute("aria-hidden", "true");
}

function getAssetMeta(symbol) {
  if (!state.data || !state.data.assets) return null;
  return state.data.assets.find((asset) => asset.symbol === symbol);
}

function getProtocolMeta(id) {
  if (!state.data || !state.data.protocols) return null;
  return state.data.protocols.find((protocol) => protocol.id === id);
}

function getWalletBalance(symbol) {
  if (!state.wallet) return 0;
  return state.wallet.balances[symbol] || 0;
}

function updateWalletBalance(symbol, amount) {
  if (!state.wallet) return;
  state.wallet.balances[symbol] = Math.max(amount, 0);
}

function getSupplyAmount(symbol) {
  const pos = state.supplyPositions.find((p) => p.symbol === symbol);
  return pos ? pos.amount : 0;
}

function reduceSupplyAmount(symbol, delta) {
  const pos = state.supplyPositions.find((p) => p.symbol === symbol);
  if (!pos) return;
  pos.amount = Math.max(pos.amount - delta, 0);
  if (pos.amount <= 1e-6) {
    state.supplyPositions = state.supplyPositions.filter((p) => p.amount > 1e-6);
  }
}

function routeColor(index) {
  const palette = [
    "linear-gradient(120deg, #7b5cff, #00f5a0)",
    "linear-gradient(120deg, #ff4d79, #ffb36b)",
    "linear-gradient(120deg, #22d3ee, #3b82f6)",
    "linear-gradient(120deg, #fcd34d, #f97316)",
  ];
  return palette[index % palette.length];
}

function truncateAddress(address) {
  if (!address) return "Wallet";
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function persistWallet() {
  localStorage.setItem(STORAGE_KEYS.wallet, JSON.stringify(state.wallet));
}

function persistSupplyPositions() {
  localStorage.setItem(STORAGE_KEYS.supply, JSON.stringify(state.supplyPositions));
}

function persistBorrowPositions() {
  localStorage.setItem(STORAGE_KEYS.borrow, JSON.stringify(state.borrowPositions));
}

function createDemoWallet() {
  return {
    address: generateAddress(),
    balances: {
      ETH: 0,
      wstETH: 0,
      USDC: 0,
      sDAI: 0,
    },
  };
}

function generateAddress() {
  const chars = "abcdef0123456789";
  let addr = "0x";
  for (let i = 0; i < 40; i += 1) {
    addr += chars[Math.floor(Math.random() * chars.length)];
  }
  return addr;
}

function formatUsd(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    localStorage.removeItem(key);
    return fallback;
  }
}

function resetAllData() {
  if (!window.confirm("Reset all mock data and disconnect wallet?")) return;
  Object.values(STORAGE_KEYS).forEach((key) => localStorage.removeItem(key));
  localStorage.removeItem("theme");
  state.walletConnected = false;
  state.wallet = null;
  state.supplyPositions = [];
  state.borrowPositions = [];
  document.body.classList.remove("light");
  closeWalletDrawer();
  updateWalletButton();
  const themeToggle = document.getElementById("themeToggle");
  if (themeToggle) {
    themeToggle.textContent = "Light";
    themeToggle.setAttribute("aria-pressed", "false");
  }
  renderAll();
}

function openWalletDrawer() {
  const drawer = document.getElementById("walletDrawer");
  if (!drawer) return;
  renderWalletDrawer();
  drawer.classList.remove("hidden");
  drawer.classList.add("open");
  drawer.setAttribute("aria-hidden", "false");
}

function closeWalletDrawer() {
  const drawer = document.getElementById("walletDrawer");
  if (!drawer) return;
  drawer.classList.remove("open");
  drawer.classList.add("hidden");
  drawer.setAttribute("aria-hidden", "true");
}

function formatAddress(addr) {
  if (!addr || addr.length < 10) return addr;
  return `${addr.slice(0, 8)}....${addr.slice(-5)}`;
}

function renderWalletDrawer() {
  const address = document.getElementById("drawerAddress");
  const total = document.getElementById("walletTotal");
  const list = document.getElementById("walletBalances");
  if (!address || !total || !list) return;

  if (!state.wallet) {
    address.textContent = "Wallet not connected";
    total.textContent = "$0.00";
    list.innerHTML = '<li><div class="asset-label">No balances</div><strong>0</strong></li>';
    return;
  }

  address.textContent = formatAddress(state.wallet.address);
  total.textContent = formatUsd(walletTotalUsd());

  const entries = Object.entries(state.wallet.balances || {}).filter(([, amount]) => amount > 0);
  if (!entries.length) {
    list.innerHTML = '<li><div class="asset-label">No balances</div><strong>0</strong></li>';
    return;
  }

  list.innerHTML = "";
  entries.forEach(([symbol, amount]) => {
    const meta = getAssetMeta(symbol);
    const item = document.createElement("li");
    item.innerHTML = `
      <div class="wallet-entry">
        <img class="asset-icon" src="${meta?.icon || "./crypto/assets/eth.svg"}" alt="${symbol}" />
        <div class="asset-label">
          ${symbol}
          <small>${meta?.name || ""}</small>
        </div>
      </div>
      <div>
        <strong>${amount.toFixed(4)}</strong>
        <div class="muted">${formatUsd(amount * (meta?.priceUsd || 1))}</div>
      </div>
    `;
    list.appendChild(item);
  });
}

function walletTotalUsd() {
  if (!state.wallet) return 0;
  return Object.entries(state.wallet.balances || {}).reduce((acc, [symbol, amount]) => {
    const meta = getAssetMeta(symbol);
    return acc + amount * (meta?.priceUsd || 1);
  }, 0);
}

function openTopUpModal() {
  const modal = document.getElementById("topUpModal");
  if (!modal) return;
  populateTopUpOptions();
  const select = document.getElementById("topUpAsset");
  const selectedSymbol = select.value || (state.data?.assets[0]?.symbol || "ETH");
  document.getElementById("topUpAmount").value = "";
  document.getElementById("topUpConversion").textContent = "";
  document.getElementById("topUpUnitAsset").classList.add("active");
  document.getElementById("topUpUnitAsset").textContent = selectedSymbol;
  document.getElementById("topUpUnitUsd").classList.remove("active");
  document.getElementById("topUpStatus").textContent = "";
  document.getElementById("topUpStatus").classList.add("hidden");
  modal.classList.remove("hidden");
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  
  // Update asset symbol when select changes
  select.onchange = () => {
    const symbol = select.value;
    document.getElementById("topUpUnitAsset").textContent = symbol;
    updateConversion("topUp", "topUpAsset", "topUpAmount", "topUpConversion");
  };
}

function closeTopUpModal() {
  const modal = document.getElementById("topUpModal");
  if (!modal) return;
  modal.classList.remove("open");
  modal.classList.add("hidden");
  modal.setAttribute("aria-hidden", "true");
}

function populateTopUpOptions() {
  const menu = document.getElementById("topUpAssetMenu");
  const input = document.getElementById("topUpAsset");
  const label = document.getElementById("topUpAssetLabel");
  const icon = document.getElementById("topUpAssetIcon");
  if (!menu || !input || !label || !icon || !state.data) return;
  closeAllDropdowns();

  menu.innerHTML = "";
  const assets = state.data.assets || [];

  const selectAsset = (symbol, fire = false) => {
    const asset = assets.find((item) => item.symbol === symbol);
    if (!asset) return;
    input.value = symbol;
    label.textContent = `${asset.symbol} · ${asset.name}`;
    icon.src = asset.icon || TOKEN_PLACEHOLDER_ICON;
    icon.alt = asset.symbol;
    document.getElementById("topUpUnitAsset").textContent = asset.symbol;
    if (fire) {
      updateConversion("topUp", "topUpAsset", "topUpAmount", "topUpConversion");
    }
  };

  assets.forEach((asset) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "dropdown-option";
    btn.innerHTML = `
      <img src="${asset.icon || TOKEN_PLACEHOLDER_ICON}" alt="${asset.symbol}" />
      <div>
        <strong>${asset.symbol}</strong>
        <small>${asset.name}</small>
      </div>
    `;
    btn.addEventListener("click", () => {
      selectAsset(asset.symbol, true);
      closeAllDropdowns();
    });
    menu.appendChild(btn);
  });

  const defaultSymbol = input.value || assets[0]?.symbol;
  if (defaultSymbol) {
    selectAsset(defaultSymbol, false);
  } else {
    label.textContent = "No assets";
    icon.src = TOKEN_PLACEHOLDER_ICON;
  }
}

function setupUnitToggle(prefix, assetElementId, amountElementId, conversionElementId) {
  const assetBtn = document.getElementById(`${prefix}UnitAsset`);
  const usdBtn = document.getElementById(`${prefix}UnitUsd`);
  const amountInput = document.getElementById(amountElementId);
  const conversionEl = document.getElementById(conversionElementId);
  
  if (!assetBtn || !usdBtn || !amountInput || !conversionEl) return;

  const toggleUnit = (unit) => {
    assetBtn.classList.toggle("active", unit === "asset");
    usdBtn.classList.toggle("active", unit === "usd");
    updateConversion(prefix, assetElementId, amountElementId, conversionElementId);
    if (prefix === "borrow") {
      renderBorrowRoute();
    }
  };

  assetBtn.addEventListener("click", () => toggleUnit("asset"));
  usdBtn.addEventListener("click", () => toggleUnit("usd"));
  amountInput.addEventListener("input", () => {
    updateConversion(prefix, assetElementId, amountElementId, conversionElementId);
    if (prefix === "borrow") {
      renderBorrowRoute();
    }
  });
}

function updateConversion(prefix, assetElementId, amountElementId, conversionElementId) {
  const assetBtn = document.getElementById(`${prefix}UnitAsset`);
  const amountInput = document.getElementById(amountElementId);
  const conversionEl = document.getElementById(conversionElementId);
  
  if (!assetBtn || !amountInput || !conversionEl) return;

  const isAsset = assetBtn.classList.contains("active");
  const amount = Number(amountInput.value) || 0;
  
  if (amount <= 0) {
    conversionEl.textContent = "";
    return;
  }

  let assetSymbol = "";
  let assetPrice = 1;
  
  if (prefix === "topUp") {
    const select = document.getElementById(assetElementId);
    if (!select) return;
    const symbol = select.value;
    const meta = getAssetMeta(symbol);
    if (!meta) return;
    assetSymbol = symbol;
    assetPrice = meta.priceUsd || 1;
  } else if (prefix === "deposit") {
    const title = document.getElementById(assetElementId);
    if (!title) return;
    const symbol = title.textContent.replace("Deposit ", "").split(" ")[0];
    const meta = getAssetMeta(symbol);
    if (!meta) return;
    assetSymbol = symbol;
    assetPrice = meta.priceUsd || 1;
  } else if (prefix === "borrow") {
    const btn = document.getElementById(assetElementId);
    if (!btn || !btn.dataset.asset) return;
    assetSymbol = btn.dataset.asset;
    const meta = getAssetMeta(assetSymbol);
    if (!meta) return;
    assetPrice = meta.priceUsd || 1;
  } else if (prefix === "repay") {
    const select = document.getElementById(assetElementId);
    if (!select || !select.value) return;
    const [symbol] = select.value.split(":");
    const meta = getAssetMeta(symbol);
    if (!meta) return;
    assetSymbol = symbol;
    assetPrice = meta.priceUsd || 1;
    const borrowSymbol = document.getElementById("repayConfirm")?.dataset.borrowSymbol;
    const borrowMeta = getAssetMeta(borrowSymbol);
    const borrowPrice = borrowMeta?.priceUsd || 1;
    assetBtn.textContent = assetSymbol;
    if (amount <= 0) {
      conversionEl.textContent = "";
      const remainingEl = document.getElementById("repayRemaining");
      if (remainingEl) {
        remainingEl.textContent = "";
        remainingEl.style.display = "none";
      }
      return;
    }
    if (isAsset) {
      const borrowAmount = (amount * assetPrice) / borrowPrice;
      conversionEl.textContent = `= ${borrowAmount.toFixed(6)} ${borrowSymbol}`;
    } else {
      const borrowAmount = amount / borrowPrice;
      conversionEl.textContent = `= ${borrowAmount.toFixed(6)} ${borrowSymbol}`;
    }
    
    // Show remaining debt
    const remainingEl = document.getElementById("repayRemaining");
    if (remainingEl) {
      const position = state.borrowPositions.find((pos) => pos.symbol === borrowSymbol);
      if (position) {
        const repayUsd = isAsset ? amount * assetPrice : amount;
        const totalDebt = position.totalAmount || position.amount || 0;
        const currentDebtUsd = totalDebt * borrowPrice;
        const remainingDebtUsd = Math.max(0, currentDebtUsd - repayUsd);
        const remainingDebt = remainingDebtUsd / borrowPrice;
        
        if (remainingDebt > 0) {
          remainingEl.textContent = `Remaining: ${remainingDebt.toFixed(4)} ${borrowSymbol} (${formatUsd(remainingDebtUsd)})`;
          remainingEl.style.display = "block";
        } else {
          remainingEl.textContent = "Full repayment";
          remainingEl.style.display = "block";
        }
      }
    }
    return;
  }

  // Update asset button text
  if (assetSymbol) {
    assetBtn.textContent = assetSymbol;
  }

  if (isAsset) {
    const usdValue = amount * assetPrice;
    conversionEl.textContent = `= ${formatUsd(usdValue)}`;
  } else {
    const assetValue = amount / assetPrice;
    conversionEl.textContent = `= ${assetValue.toFixed(6)} ${assetSymbol}`;
  }
}

function getCurrentUnit(prefix) {
  const assetBtn = document.getElementById(`${prefix}UnitAsset`);
  return assetBtn?.classList.contains("active") ? "asset" : "usd";
}

function handleTopUp(event) {
  event.preventDefault();
  if (!state.walletConnected || !state.wallet) {
    connectWallet();
    return;
  }

  const asset = document.getElementById("topUpAsset").value;
  const unit = getCurrentUnit("topUp");
  let amount = Number(document.getElementById("topUpAmount").value);
  const status = document.getElementById("topUpStatus");
  status.textContent = "";
  status.classList.remove("hidden");

  if (!asset || !Number.isFinite(amount) || amount <= 0) {
    status.textContent = "Enter amount to top up.";
    return;
  }

  const meta = getAssetMeta(asset);
  const price = meta?.priceUsd || 1;
  if (unit === "usd") {
    amount = amount / price;
  }

  updateWalletBalance(asset, getWalletBalance(asset) + amount);
  persistWallet();
  document.getElementById("topUpAmount").value = "";
  document.getElementById("topUpConversion").textContent = "";
  status.textContent = `Added ${amount.toFixed(4)} ${asset}`;
  renderWalletDrawer();
  renderMarkets();
  renderPortfolio();
  closeTopUpModal();
}

function copyAddress() {
  if (!state.wallet || !state.wallet.address) return;
  navigator.clipboard.writeText(state.wallet.address).then(() => {
    const btn = document.getElementById("copyAddress");
    const original = btn.textContent;
    btn.textContent = "✓";
    setTimeout(() => {
      btn.textContent = original;
    }, 1500);
  });
}

function setupDropdowns() {
  document.querySelectorAll(".dropdown-toggle").forEach((toggle) => {
    toggle.addEventListener("click", (event) => {
      const dropdown = toggle.closest(".dropdown");
      if (!dropdown || dropdown.classList.contains("disabled")) return;
      const isOpen = dropdown.classList.contains("open");
      closeAllDropdowns();
      if (!isOpen) dropdown.classList.add("open");
    });
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".dropdown")) {
      closeAllDropdowns();
    }
  });
}

function closeAllDropdowns() {
  document.querySelectorAll(".dropdown.open").forEach((dropdown) => dropdown.classList.remove("open"));
}

window.addEventListener("DOMContentLoaded", init);

