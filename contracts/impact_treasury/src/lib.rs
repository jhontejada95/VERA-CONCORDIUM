#![no_std]

use concordium_std::*;

/// Default whitelisted cause IDs.
pub const CAUSE_COMMUNITY_SENSORS: u8 = 0;
pub const CAUSE_VERIFIED_REFORESTATION: u8 = 1;
pub const CAUSE_AGENT_RESERVE: u8 = 2;

/// Total basis points representing 100.00%.
pub const TOTAL_BPS: u16 = 10_000;

/// Bounded spend guardrails (anticipating Concordium Protocol-Level Locks).
#[derive(Serialize, SchemaType, Clone, Copy, Debug, PartialEq, Eq)]
pub struct BoundedSpendPolicy {
    pub max_single_allocation: Amount,
    pub total_budget_cap: Amount,
    pub expires_at: Timestamp,
}

/// Initialization parameters for `impact_treasury`.
#[derive(Serialize, SchemaType, Clone, Copy, Debug, PartialEq, Eq)]
pub struct InitParams {
    pub max_single_allocation: Amount,
    pub total_budget_cap: Amount,
    pub expires_at: Timestamp,
}

/// Parameters for `allocate_impact`.
#[derive(Serialize, SchemaType, Clone, Copy, Debug, PartialEq, Eq)]
pub struct AllocateImpactParams {
    pub evidence_id: [u8; 32],
    pub sensors_bps: u16,
    pub reforestation_bps: u16,
    pub reserve_bps: u16,
}

/// Parameters for toggling a whitelisted cause.
#[derive(Serialize, SchemaType, Clone, Copy, Debug, PartialEq, Eq)]
pub struct SetCauseActiveParams {
    pub cause_id: u8,
    pub active: bool,
}

/// Stored metadata & balance for a whitelisted impact cause.
#[derive(Serialize, SchemaType, Clone, Debug, PartialEq, Eq)]
pub struct CauseInfo {
    pub cause_id: u8,
    pub slug: String,
    pub active: bool,
    pub total_allocated: Amount,
    pub allocation_count: u64,
}

/// Stored record of an idempotent impact allocation.
#[derive(Serialize, SchemaType, Clone, Copy, Debug, PartialEq, Eq)]
pub struct AllocationRecord {
    pub evidence_id: [u8; 32],
    pub total_amount: Amount,
    pub sensors_amount: Amount,
    pub reforestation_amount: Amount,
    pub reserve_amount: Amount,
    pub allocated_at: Timestamp,
    pub allocated_by: AccountAddress,
}

/// Summary view of the Impact Treasury state.
#[derive(Serialize, SchemaType, Clone, Debug, PartialEq, Eq)]
pub struct TreasuryInfo {
    pub admin: AccountAddress,
    pub agent: AccountAddress,
    pub paused: bool,
    pub policy: BoundedSpendPolicy,
    pub balance: Amount,
    pub total_allocated: Amount,
    pub allocation_count: u64,
    pub sensors_total: Amount,
    pub reforestation_total: Amount,
    pub reserve_total: Amount,
}

/// Contract state for `impact_treasury`.
#[derive(Serial, DeserialWithState)]
#[concordium(state_parameter = "S")]
pub struct State<S = StateApi> {
    pub admin: AccountAddress,
    pub agent: AccountAddress,
    pub paused: bool,
    pub policy: BoundedSpendPolicy,
    pub causes: StateMap<u8, CauseInfo, S>,
    pub allocations: StateMap<[u8; 32], AllocationRecord, S>,
    pub total_allocated: Amount,
    pub allocation_count: u64,
}

/// Events emitted by `impact_treasury`.
#[derive(Serialize, SchemaType, Debug, PartialEq, Eq)]
pub enum Event {
    ImpactAllocated {
        evidence_id: [u8; 32],
        total_amount: Amount,
        sensors_amount: Amount,
        reforestation_amount: Amount,
        reserve_amount: Amount,
        allocated_by: AccountAddress,
        allocated_at: Timestamp,
    },
    BoundedPolicyUpdated {
        max_single_allocation: Amount,
        total_budget_cap: Amount,
        expires_at: Timestamp,
        updated_by: AccountAddress,
    },
    CauseStatusUpdated {
        cause_id: u8,
        active: bool,
        updated_by: AccountAddress,
    },
    PauseStateChanged {
        paused: bool,
        changed_by: AccountAddress,
    },
}

/// Custom errors for `impact_treasury`.
#[derive(Debug, PartialEq, Eq, Reject, Serialize, SchemaType)]
pub enum Error {
    #[from(ParseError)]
    ParseParams,
    LogFull,
    Unauthorized,
    ContractPaused,
    ZeroAmount,
    AlreadyAllocated,
    InvalidSplitBasisPoints,
    SpendingAuthorityExpired,
    ExceedsSingleAllocationCap,
    ExceedsTotalBudgetCap,
    CauseNotWhitelistedOrInactive,
}

fn ensure_admin(ctx: &ReceiveContext, state: &State) -> Result<AccountAddress, Error> {
    match ctx.sender() {
        Address::Account(acc) if acc == state.admin => Ok(acc),
        _ => Err(Error::Unauthorized),
    }
}

fn ensure_agent_or_admin(ctx: &ReceiveContext, state: &State) -> Result<AccountAddress, Error> {
    match ctx.sender() {
        Address::Account(acc) if acc == state.agent || acc == state.admin => Ok(acc),
        _ => Err(Error::Unauthorized),
    }
}

/// Initialize the Impact Treasury with bounded spend limits and 3 whitelisted causes.
#[init(
    contract = "impact_treasury",
    parameter = "InitParams",
    event = "Event",
    error = "Error"
)]
fn init(ctx: &InitContext, state_builder: &mut StateBuilder) -> InitResult<State> {
    let params: InitParams = ctx.parameter_cursor().get()?;
    let origin = ctx.init_origin();

    let mut causes = state_builder.new_map();
    causes.insert(
        CAUSE_COMMUNITY_SENSORS,
        CauseInfo {
            cause_id: CAUSE_COMMUNITY_SENSORS,
            slug: String::from("community_sensors"),
            active: true,
            total_allocated: Amount::zero(),
            allocation_count: 0,
        },
    );
    causes.insert(
        CAUSE_VERIFIED_REFORESTATION,
        CauseInfo {
            cause_id: CAUSE_VERIFIED_REFORESTATION,
            slug: String::from("verified_reforestation"),
            active: true,
            total_allocated: Amount::zero(),
            allocation_count: 0,
        },
    );
    causes.insert(
        CAUSE_AGENT_RESERVE,
        CauseInfo {
            cause_id: CAUSE_AGENT_RESERVE,
            slug: String::from("agent_reserve"),
            active: true,
            total_allocated: Amount::zero(),
            allocation_count: 0,
        },
    );

    Ok(State {
        admin: origin,
        agent: origin,
        paused: false,
        policy: BoundedSpendPolicy {
            max_single_allocation: params.max_single_allocation,
            total_budget_cap: params.total_budget_cap,
            expires_at: params.expires_at,
        },
        causes,
        allocations: state_builder.new_map(),
        total_allocated: Amount::zero(),
        allocation_count: 0,
    })
}

/// Autonomously allocate earned CCD across whitelisted impact causes under bounded spend guardrails.
#[receive(
    contract = "impact_treasury",
    name = "allocate_impact",
    parameter = "AllocateImpactParams",
    payable,
    mutable,
    enable_logger,
    error = "Error"
)]
fn allocate_impact(
    ctx: &ReceiveContext,
    host: &mut Host<State>,
    amount: Amount,
    logger: &mut Logger,
) -> Result<(), Error> {
    let caller = ensure_agent_or_admin(ctx, host.state())?;
    ensure!(!host.state().paused, Error::ContractPaused);
    ensure!(amount > Amount::zero(), Error::ZeroAmount);

    let params: AllocateImpactParams = ctx.parameter_cursor().get()?;
    let now = ctx.metadata().slot_time();

    // 1. Bounded Spend Guardrails
    ensure!(
        now <= host.state().policy.expires_at,
        Error::SpendingAuthorityExpired
    );
    ensure!(
        amount <= host.state().policy.max_single_allocation,
        Error::ExceedsSingleAllocationCap
    );
    let projected_total = host.state().total_allocated.micro_ccd()
        .checked_add(amount.micro_ccd())
        .ok_or(Error::ExceedsTotalBudgetCap)?;
    ensure!(
        projected_total <= host.state().policy.total_budget_cap.micro_ccd(),
        Error::ExceedsTotalBudgetCap
    );

    // 2. Anti-replay: one allocation per evidence_id
    ensure!(
        host.state().allocations.get(&params.evidence_id).is_none(),
        Error::AlreadyAllocated
    );

    // 3. Basis-point split validation (must sum to 10,000 = 100.00%)
    let bps_sum = u32::from(params.sensors_bps)
        + u32::from(params.reforestation_bps)
        + u32::from(params.reserve_bps);
    ensure!(bps_sum == u32::from(TOTAL_BPS), Error::InvalidSplitBasisPoints);

    // 4. Compute exact microCCD split without rounding dust loss
    let total_micro = u128::from(amount.micro_ccd());
    let sensors_micro = ((total_micro * u128::from(params.sensors_bps)) / u128::from(TOTAL_BPS)) as u64;
    let reforestation_micro =
        ((total_micro * u128::from(params.reforestation_bps)) / u128::from(TOTAL_BPS)) as u64;
    let reserve_micro = amount
        .micro_ccd()
        .saturating_sub(sensors_micro)
        .saturating_sub(reforestation_micro);

    let sensors_amount = Amount::from_micro_ccd(sensors_micro);
    let reforestation_amount = Amount::from_micro_ccd(reforestation_micro);
    let reserve_amount = Amount::from_micro_ccd(reserve_micro);

    // 5. Verify all non-zero target causes are whitelisted & active
    if sensors_micro > 0 {
        let active = host
            .state()
            .causes
            .get(&CAUSE_COMMUNITY_SENSORS)
            .map(|c| c.active)
            .unwrap_or(false);
        ensure!(active, Error::CauseNotWhitelistedOrInactive);
    }
    if reforestation_micro > 0 {
        let active = host
            .state()
            .causes
            .get(&CAUSE_VERIFIED_REFORESTATION)
            .map(|c| c.active)
            .unwrap_or(false);
        ensure!(active, Error::CauseNotWhitelistedOrInactive);
    }
    if reserve_micro > 0 {
        let active = host
            .state()
            .causes
            .get(&CAUSE_AGENT_RESERVE)
            .map(|c| c.active)
            .unwrap_or(false);
        ensure!(active, Error::CauseNotWhitelistedOrInactive);
    }

    // 6. Commit state updates
    let state = host.state_mut();
    if sensors_micro > 0 {
        if let Some(mut cause) = state.causes.get_mut(&CAUSE_COMMUNITY_SENSORS) {
            cause.total_allocated += sensors_amount;
            cause.allocation_count += 1;
        }
    }
    if reforestation_micro > 0 {
        if let Some(mut cause) = state.causes.get_mut(&CAUSE_VERIFIED_REFORESTATION) {
            cause.total_allocated += reforestation_amount;
            cause.allocation_count += 1;
        }
    }
    if reserve_micro > 0 {
        if let Some(mut cause) = state.causes.get_mut(&CAUSE_AGENT_RESERVE) {
            cause.total_allocated += reserve_amount;
            cause.allocation_count += 1;
        }
    }

    state.allocations.insert(
        params.evidence_id,
        AllocationRecord {
            evidence_id: params.evidence_id,
            total_amount: amount,
            sensors_amount,
            reforestation_amount,
            reserve_amount,
            allocated_at: now,
            allocated_by: caller,
        },
    );
    state.total_allocated += amount;
    state.allocation_count += 1;

    logger
        .log(&Event::ImpactAllocated {
            evidence_id: params.evidence_id,
            total_amount: amount,
            sensors_amount,
            reforestation_amount,
            reserve_amount,
            allocated_by: caller,
            allocated_at: now,
        })
        .map_err(|_| Error::LogFull)?;

    Ok(())
}

/// Update bounded spend limits (admin only).
#[receive(
    contract = "impact_treasury",
    name = "update_bounded_policy",
    parameter = "BoundedSpendPolicy",
    mutable,
    enable_logger,
    error = "Error"
)]
fn update_bounded_policy(
    ctx: &ReceiveContext,
    host: &mut Host<State>,
    logger: &mut Logger,
) -> Result<(), Error> {
    let caller = ensure_admin(ctx, host.state())?;
    let policy: BoundedSpendPolicy = ctx.parameter_cursor().get()?;
    host.state_mut().policy = policy;

    logger
        .log(&Event::BoundedPolicyUpdated {
            max_single_allocation: policy.max_single_allocation,
            total_budget_cap: policy.total_budget_cap,
            expires_at: policy.expires_at,
            updated_by: caller,
        })
        .map_err(|_| Error::LogFull)?;
    Ok(())
}

/// Enable or disable a whitelisted cause (admin only).
#[receive(
    contract = "impact_treasury",
    name = "set_cause_active",
    parameter = "SetCauseActiveParams",
    mutable,
    enable_logger,
    error = "Error"
)]
fn set_cause_active(
    ctx: &ReceiveContext,
    host: &mut Host<State>,
    logger: &mut Logger,
) -> Result<(), Error> {
    let caller = ensure_admin(ctx, host.state())?;
    let params: SetCauseActiveParams = ctx.parameter_cursor().get()?;

    {
        let mut cause = host
            .state_mut()
            .causes
            .get_mut(&params.cause_id)
            .ok_or(Error::CauseNotWhitelistedOrInactive)?;
        cause.active = params.active;
    }

    logger
        .log(&Event::CauseStatusUpdated {
            cause_id: params.cause_id,
            active: params.active,
            updated_by: caller,
        })
        .map_err(|_| Error::LogFull)?;
    Ok(())
}

/// Pause or unpause the contract (admin only).
#[receive(
    contract = "impact_treasury",
    name = "set_paused",
    parameter = "bool",
    mutable,
    enable_logger,
    error = "Error"
)]
fn set_paused(
    ctx: &ReceiveContext,
    host: &mut Host<State>,
    logger: &mut Logger,
) -> Result<(), Error> {
    let caller = ensure_admin(ctx, host.state())?;
    let paused: bool = ctx.parameter_cursor().get()?;
    host.state_mut().paused = paused;

    logger
        .log(&Event::PauseStateChanged {
            paused,
            changed_by: caller,
        })
        .map_err(|_| Error::LogFull)?;
    Ok(())
}

/// Read-only summary of the Impact Treasury state and cause balances.
#[receive(
    contract = "impact_treasury",
    name = "get_treasury_info",
    return_value = "TreasuryInfo"
)]
fn get_treasury_info(_ctx: &ReceiveContext, host: &Host<State>) -> ReceiveResult<TreasuryInfo> {
    let state = host.state();
    let sensors_total = state
        .causes
        .get(&CAUSE_COMMUNITY_SENSORS)
        .map(|c| c.total_allocated)
        .unwrap_or_else(Amount::zero);
    let reforestation_total = state
        .causes
        .get(&CAUSE_VERIFIED_REFORESTATION)
        .map(|c| c.total_allocated)
        .unwrap_or_else(Amount::zero);
    let reserve_total = state
        .causes
        .get(&CAUSE_AGENT_RESERVE)
        .map(|c| c.total_allocated)
        .unwrap_or_else(Amount::zero);

    Ok(TreasuryInfo {
        admin: state.admin,
        agent: state.agent,
        paused: state.paused,
        policy: state.policy,
        balance: host.self_balance(),
        total_allocated: state.total_allocated,
        allocation_count: state.allocation_count,
        sensors_total,
        reforestation_total,
        reserve_total,
    })
}

/// Read-only lookup for an allocation by evidence_id.
#[receive(
    contract = "impact_treasury",
    name = "get_allocation",
    parameter = "[u8; 32]",
    return_value = "Option<AllocationRecord>"
)]
fn get_allocation(
    ctx: &ReceiveContext,
    host: &Host<State>,
) -> ReceiveResult<Option<AllocationRecord>> {
    let evidence_id: [u8; 32] = ctx.parameter_cursor().get()?;
    Ok(host.state().allocations.get(&evidence_id).map(|r| *r))
}

#[concordium_cfg_test]
mod tests {
    #[cfg(target_arch = "wasm32")]
    use super::*;
    #[cfg(target_arch = "wasm32")]
    use concordium_std::test_env::TestEnv;

    #[cfg(target_arch = "wasm32")]
    const ADMIN: AccountAddress = AccountAddress([1u8; 32]);
    #[cfg(target_arch = "wasm32")]
    const STRANGER: AccountAddress = AccountAddress([2u8; 32]);

    #[cfg(target_arch = "wasm32")]
    fn setup_host(expires_at_ms: u64) -> Host<State> {
        let init_params = InitParams {
            max_single_allocation: Amount::from_ccd(10),
            total_budget_cap: Amount::from_ccd(50),
            expires_at: Timestamp::from_timestamp_millis(expires_at_ms),
        };
        TestEnv
            .set_init_origin(ADMIN)
            .set_parameter(0, &to_bytes(&init_params));

        let init_ctx = InitContext::default();
        let state_api = ExternStateApi::open();
        let mut state_builder = StateBuilder::open(state_api);
        let state = init(&init_ctx, &mut state_builder).expect("init succeeds");
        TestEnv.set_receive_balance(Amount::zero());
        ExternHost {
            state,
            state_builder,
        }
    }

    #[cfg(target_arch = "wasm32")]
    #[concordium_test]
    fn test_allocate_impact_split_and_anti_replay() {
        let mut host = setup_host(10_000);
        let ctx = ReceiveContext::default();
        let mut logger = Logger::default();

        let evidence_id = [7u8; 32];
        let params = AllocateImpactParams {
            evidence_id,
            sensors_bps: 5_000,
            reforestation_bps: 3_000,
            reserve_bps: 2_000,
        };
        TestEnv
            .set_receive_sender(Address::Account(ADMIN))
            .set_slot_time(Timestamp::from_timestamp_millis(2_000))
            .set_parameter(0, &to_bytes(&params));

        let amount = Amount::from_ccd(1);
        allocate_impact(&ctx, &mut host, amount, &mut logger).expect("first allocation succeeds");

        let info = get_treasury_info(&ctx, &host).expect("view succeeds");
        claim_eq!(info.total_allocated, Amount::from_ccd(1));
        claim_eq!(info.allocation_count, 1);
        claim_eq!(info.sensors_total, Amount::from_micro_ccd(500_000));
        claim_eq!(info.reforestation_total, Amount::from_micro_ccd(300_000));
        claim_eq!(info.reserve_total, Amount::from_micro_ccd(200_000));

        // Duplicate evidence_id must fail with AlreadyAllocated
        TestEnv.set_parameter(0, &to_bytes(&params));
        let err = allocate_impact(&ctx, &mut host, amount, &mut logger).expect_err("replay rejected");
        claim_eq!(err, Error::AlreadyAllocated);
    }

    #[cfg(target_arch = "wasm32")]
    #[concordium_test]
    fn test_bounded_spend_caps_and_expiry() {
        let mut host = setup_host(5_000);
        let ctx = ReceiveContext::default();
        let mut logger = Logger::default();

        let params = AllocateImpactParams {
            evidence_id: [9u8; 32],
            sensors_bps: 10_000,
            reforestation_bps: 0,
            reserve_bps: 0,
        };
        TestEnv
            .set_receive_sender(Address::Account(ADMIN))
            .set_slot_time(Timestamp::from_timestamp_millis(2_000))
            .set_parameter(0, &to_bytes(&params));

        // Exceeds single allocation cap (10 CCD)
        let err = allocate_impact(&ctx, &mut host, Amount::from_ccd(11), &mut logger)
            .expect_err("exceeds single cap");
        claim_eq!(err, Error::ExceedsSingleAllocationCap);

        // Expired authority
        TestEnv
            .set_slot_time(Timestamp::from_timestamp_millis(6_000))
            .set_parameter(0, &to_bytes(&params));
        let err = allocate_impact(&ctx, &mut host, Amount::from_ccd(1), &mut logger)
            .expect_err("expired authority");
        claim_eq!(err, Error::SpendingAuthorityExpired);
    }

    #[cfg(target_arch = "wasm32")]
    #[concordium_test]
    fn test_unauthorized_and_invalid_split_rejected() {
        let mut host = setup_host(10_000);
        let ctx = ReceiveContext::default();
        let mut logger = Logger::default();

        let params = AllocateImpactParams {
            evidence_id: [3u8; 32],
            sensors_bps: 5_000,
            reforestation_bps: 5_000,
            reserve_bps: 0,
        };
        TestEnv
            .set_receive_sender(Address::Account(STRANGER))
            .set_slot_time(Timestamp::from_timestamp_millis(2_000))
            .set_parameter(0, &to_bytes(&params));

        let err = allocate_impact(&ctx, &mut host, Amount::from_ccd(1), &mut logger)
            .expect_err("stranger rejected");
        claim_eq!(err, Error::Unauthorized);

        // Invalid basis points sum
        let bad = AllocateImpactParams {
            evidence_id: [4u8; 32],
            sensors_bps: 5_000,
            reforestation_bps: 4_000,
            reserve_bps: 0,
        };
        TestEnv
            .set_receive_sender(Address::Account(ADMIN))
            .set_parameter(0, &to_bytes(&bad));
        let err = allocate_impact(&ctx, &mut host, Amount::from_ccd(1), &mut logger)
            .expect_err("bad bps rejected");
        claim_eq!(err, Error::InvalidSplitBasisPoints);
    }

    #[cfg(target_arch = "wasm32")]
    #[concordium_test]
    fn test_inactive_cause_rejected() {
        let mut host = setup_host(10_000);
        let ctx = ReceiveContext::default();
        let mut logger = Logger::default();

        // Deactivate reforestation cause
        let toggle = SetCauseActiveParams {
            cause_id: CAUSE_VERIFIED_REFORESTATION,
            active: false,
        };
        TestEnv
            .set_receive_sender(Address::Account(ADMIN))
            .set_slot_time(Timestamp::from_timestamp_millis(2_000))
            .set_parameter(0, &to_bytes(&toggle));
        set_cause_active(&ctx, &mut host, &mut logger).expect("toggle succeeds");

        // Allocation routing funds to inactive cause must fail
        let params = AllocateImpactParams {
            evidence_id: [5u8; 32],
            sensors_bps: 5_000,
            reforestation_bps: 5_000,
            reserve_bps: 0,
        };
        TestEnv.set_parameter(0, &to_bytes(&params));
        let err = allocate_impact(&ctx, &mut host, Amount::from_ccd(1), &mut logger)
            .expect_err("inactive cause rejected");
        claim_eq!(err, Error::CauseNotWhitelistedOrInactive);
    }
}
