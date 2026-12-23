"""
Authentication API routes: registration, login, current-user fetch, and username availability.
Migrated to SQLAlchemy Core abstraction layer.
"""
import hmac
import json
import re
import random
import secrets
from typing import Dict, Any, List, Optional
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, HTTPException, Depends, Query, Request
from pydantic import BaseModel
from sqlalchemy import select, insert, update, or_, and_, func

from app.config import settings
from app.core.limiter import limiter, get_otp_key
from app.schemas.auth_schemas import (
    RegisterRequest,
    LoginRequest,
    LoginResponse,
    UserProfile,
    ProfileUpdateRequest,
    ChangePasswordRequest,
    ResetPasswordRequest,
    CheckUsernameResponse,
    SendOtpRequest,
    VerifyOtpRequest,
    LoginWithOtpRequest,
    ResetPasswordWithOtpRequest,
    GoogleAuthRequest,
    OtpResponse,
    RefreshTokenRequest,
    TokenRefreshResponse,
)
from app.core.auth import (
    hash_password, verify_password,
    create_access_token, create_refresh_token,
    decode_refresh_token, bump_token_version,
    get_current_user, require_role,
)
from app.core.notification_service import send_email_otp, send_sms_otp, get_free_otp_capabilities
from app.core.captcha_service import generate_captcha_challenge, verify_captcha_challenge
from app.models import normalize_phone
from app.db import get_db_connection, users_table, otps_table, row_to_dict
from app.core.activity_logger import log_activity

router = APIRouter(prefix="/auth", tags=["Authentication"])


def validate_mobile_number(phone_str: str) -> str:
    """
    Validates that the provided phone number is a valid 10-digit Indian mobile number.
    Rejects text or arbitrary numbers.
    Returns the normalized 10-digit string.
    """
    if not phone_str:
        raise HTTPException(
            status_code=400,
            detail="Kripya ek maanya 10-digit mobile number darz karein (e.g. 9876543210)."
        )

    cleaned = phone_str.strip()
    digits = re.sub(r"[^\d]", "", cleaned)
    if digits.startswith("91") and len(digits) == 12:
        digits = digits[2:]
    elif digits.startswith("0") and len(digits) == 11:
        digits = digits[1:]

    if not re.match(r"^[6-9]\d{9}$", digits):
        raise HTTPException(
            status_code=400,
            detail="Kripya ek maanya 10-digit mobile number darz karein (e.g. 9876543210). Keval anko ka prayog karein."
        )

    return digits


def generate_username_suggestions(candidate: str, full_name: str, conn=None) -> List[str]:
    """
    Generates 3 to 4 unique, clean username suggestions based on user input or name,
    ensuring none of them already exist in the database.
    """
    base_raw = candidate if candidate and len(candidate.strip()) >= 2 else full_name
    base = re.sub(r"[^a-zA-Z0-9]", "", base_raw or "user").lower()
    if len(base) < 3:
        base = (base + "user")[:6]
    base = base[:12]

    current_yr = str(datetime.now().year)[-2:]
    pool = [
        f"{base}{random.randint(10, 99)}",
        f"{base}_{current_yr}",
        f"{base}_uk",
        f"{base}_{random.randint(100, 999)}",
        f"{base}786",
        f"{base}_doc",
    ]

    name_parts = [re.sub(r"[^a-zA-Z0-9]", "", p).lower() for p in (full_name or "").split() if p]
    if len(name_parts) >= 2:
        pool.insert(0, f"{name_parts[0]}_{name_parts[1]}")
        pool.insert(1, f"{name_parts[0]}_{name_parts[1]}{random.randint(1, 99)}")

    suggestions = []
    seen = set()

    def check_pool(connection):
        for cand in pool:
            cand_clean = cand.lower()
            if cand_clean in seen:
                continue
            seen.add(cand_clean)

            stmt = select(users_table.c.id).where(func.lower(users_table.c.username) == cand_clean)
            existing = connection.execute(stmt).fetchone()
            if not existing:
                suggestions.append(cand_clean)
            if len(suggestions) >= 4:
                break

    if conn is not None:
        check_pool(conn)
    else:
        with get_db_connection() as c:
            check_pool(c)

    return suggestions


@router.get("/check-username", response_model=CheckUsernameResponse)
async def check_username(
    username: str = Query(..., min_length=1),
    name: Optional[str] = Query("")
):
    """
    Checks whether a chosen username is available.
    If already acquired, automatically generates available suggestions.
    """
    clean_user = username.strip().lower()

    with get_db_connection() as conn:
        if not re.match(r"^[a-z0-9_]{3,20}$", clean_user):
            suggestions = generate_username_suggestions(clean_user, name or "", conn)
            return CheckUsernameResponse(
                username=clean_user,
                available=False,
                suggestions=suggestions
            )

        stmt = select(users_table.c.id).where(func.lower(users_table.c.username) == clean_user)
        existing = conn.execute(stmt).fetchone()
        if existing:
            suggestions = generate_username_suggestions(clean_user, name or "", conn)
            return CheckUsernameResponse(
                username=clean_user,
                available=False,
                suggestions=suggestions
            )

        return CheckUsernameResponse(
            username=clean_user,
            available=True,
            suggestions=[]
        )


def _enforce_captcha_if_present_or_required(request: Request, captcha_id: Optional[str], captcha_answer: Optional[str]) -> None:
    """Validates CAPTCHA when provided, requested by client header, or globally enforced."""
    header_required = bool(request and request.headers.get("x-require-captcha") == "1")
    must_verify = bool(
        settings.REQUIRE_AUTH_CAPTCHA
        or header_required
        or captcha_id is not None
        or captcha_answer is not None
    )
    if must_verify:
        verify_captcha_challenge(captcha_id, captcha_answer)


@router.get("/captcha")
@limiter.limit("30/minute")
async def get_captcha(request: Request):
    """Generates a free cryptographic SVG math challenge for login & signup forms."""
    return generate_captcha_challenge()


@router.post("/register", response_model=LoginResponse)
@limiter.limit("5/minute")
async def register_user(request: Request, req: RegisterRequest):
    """
    Register a new user account.
    - Strictly validates 10-digit mobile number.
    - Validates custom unique username (or auto-generates if omitted).
    - Validates optional Gmail / Email address.
    """
    _enforce_captcha_if_present_or_required(request, req.captcha_id, req.captcha_answer)
    if req.role not in ("patient", "asha", "admin"):
        raise HTTPException(status_code=400, detail="Invalid role. Must be: patient, asha, or admin")

    if req.role != "patient":
        raise HTTPException(
            status_code=403,
            detail="Only patient accounts can be self-registered. ASHA/Admin accounts must be created by an administrator."
        )

    if not req.name or len(req.name.strip()) < 2:
        raise HTTPException(status_code=400, detail="Kripya apna pura naam darz karein (kam se kam 2 akshar).")

    if not req.password or len(req.password.strip()) < 6:
        raise HTTPException(status_code=400, detail="Password kam se kam 6 aksharon ka hona chahiye.")

    norm_phone = validate_mobile_number(req.phone)

    clean_email = None
    if req.email and req.email.strip():
        clean_email = req.email.strip().lower()
        if not re.match(r"^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$", clean_email):
            raise HTTPException(status_code=400, detail="Kripya ek maanya email ya Gmail pata darz karein.")

    with get_db_connection() as conn:
        stmt_phone = select(users_table.c.id).where(users_table.c.phone == norm_phone)
        if conn.execute(stmt_phone).fetchone():
            raise HTTPException(status_code=409, detail="Is mobile number se pehle se account bana hua hai. Kripya login karein.")

        if clean_email:
            stmt_email = select(users_table.c.id).where(func.lower(users_table.c.email) == clean_email)
            if conn.execute(stmt_email).fetchone():
                raise HTTPException(status_code=409, detail="Is email/Gmail se pehle se account bana hua hai. Kripya login karein.")

        chosen_username = (req.username or "").strip().lower()
        if chosen_username:
            if not re.match(r"^[a-z0-9_]{3,20}$", chosen_username):
                raise HTTPException(
                    status_code=400,
                    detail="Username 3 se 20 aksharon ka hona chahiye (sirf a-z, 0-9 aur underscore '_' maanya hain)."
                )
            stmt_user = select(users_table.c.id).where(func.lower(users_table.c.username) == chosen_username)
            if conn.execute(stmt_user).fetchone():
                suggestions = generate_username_suggestions(chosen_username, req.name, conn)
                sugg_str = ", ".join(suggestions[:3])
                raise HTTPException(
                    status_code=409,
                    detail=f"Username '{chosen_username}' pehle se uplabdh nahi hai. Yeh chunein: {sugg_str}"
                )
        else:
            suggestions = generate_username_suggestions(req.name, req.name, conn)
            chosen_username = suggestions[0] if suggestions else f"user_{norm_phone[-4:]}"

        hashed = hash_password(req.password)
        ins = insert(users_table).values(
            name=req.name.strip(),
            phone=norm_phone,
            hashed_password=hashed,
            role=req.role,
            village=req.village.strip(),
            username=chosen_username,
            email=clean_email,
        )
        res = conn.execute(ins)
        user_id = res.inserted_primary_key[0] if res.inserted_primary_key else None

        row = conn.execute(select(users_table).where(users_table.c.id == user_id)).fetchone()
        user_dict = row_to_dict(row)

        client_ip = request.client.host if (request and request.client) else None
        log_activity(
            action="REGISTER",
            user_id=user_id,
            user_name=req.name.strip(),
            user_role=req.role,
            description=f"New {req.role} account created ({chosen_username})",
            village=req.village.strip(),
            ip_address=client_ip,
            metadata={"phone": norm_phone, "email": clean_email},
            conn=conn
        )

        token_version = 0
        token = create_access_token({"user_id": user_id, "role": req.role, "token_version": token_version})
        refresh_token = create_refresh_token({"user_id": user_id, "token_version": token_version})

        return LoginResponse(
            access_token=token,
            refresh_token=refresh_token,
            user=UserProfile(**user_dict)
        )


@router.post("/login", response_model=LoginResponse)
@limiter.limit("5/minute")
async def login_user(request: Request, req: LoginRequest):
    """
    Authenticate a user via Username, Gmail/Email, OR Mobile Number and return a JWT access token.
    """
    _enforce_captcha_if_present_or_required(request, req.captcha_id, req.captcha_answer)
    identifier = (req.identifier or req.phone or "").strip()
    if not identifier:
        raise HTTPException(status_code=400, detail="Username, Email/Gmail ya Mobile Number darz karein.")

    norm_phone = normalize_phone(identifier)
    ident_lower = identifier.lower()

    with get_db_connection() as conn:
        stmt = select(users_table).where(
            or_(
                users_table.c.phone == identifier,
                users_table.c.phone == norm_phone,
                func.lower(users_table.c.username) == ident_lower,
                func.lower(users_table.c.email) == ident_lower
            )
        )
        row = conn.execute(stmt).fetchone()

        if not row:
            raise HTTPException(
                status_code=401,
                detail="Galat login jankari. Kripya apna Username, Email ya Mobile Number aur password janch kar fir koshish karein."
            )

        user_dict = row_to_dict(row)
        if not verify_password(req.password, user_dict["hashed_password"]):
            raise HTTPException(
                status_code=401,
                detail="Galat password. Kripya sahi password darz karein."
            )

        token_ver = user_dict.get("token_version", 0) or 0
        token = create_access_token({"user_id": user_dict["id"], "role": user_dict["role"], "token_version": token_ver})
        refresh_token = create_refresh_token({"user_id": user_dict["id"], "token_version": token_ver})

        client_ip = request.client.host if (request and request.client) else None
        ua = request.headers.get("user-agent", "Unknown") if request else "Unknown"
        log_activity(
            action="LOGIN",
            user_id=user_dict["id"],
            user_name=user_dict["name"],
            user_role=user_dict["role"],
            description=f"User signed in via {identifier}",
            village=user_dict.get("village", ""),
            ip_address=client_ip,
            metadata={"user_agent": ua[:120], "identifier": identifier},
            conn=conn
        )

        return LoginResponse(
            access_token=token,
            refresh_token=refresh_token,
            user=UserProfile(**user_dict)
        )


@router.post("/refresh", response_model=TokenRefreshResponse)
@limiter.limit("20/minute")
async def refresh_access_token(request: Request, req: RefreshTokenRequest):
    """
    Validates a JWT refresh token and returns a newly rotated access token + refresh token.
    Enforces revocation via token_version check.
    """
    payload = decode_refresh_token(req.refresh_token)
    user_id = payload.get("user_id")
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid token payload")

    with get_db_connection() as conn:
        stmt = select(users_table).where(users_table.c.id == user_id)
        row = conn.execute(stmt).fetchone()

        if not row:
            raise HTTPException(status_code=404, detail="User not found")

        user_dict = row_to_dict(row)
        token_ver = payload.get("token_version", 0)
        db_ver = user_dict.get("token_version", 0) or 0
        if token_ver < db_ver:
            raise HTTPException(
                status_code=401,
                detail="Refresh token has been revoked. Please log in again."
            )

        new_access_token = create_access_token({
            "user_id": user_dict["id"],
            "role": user_dict["role"],
            "token_version": db_ver,
        })
        new_refresh_token = create_refresh_token({
            "user_id": user_dict["id"],
            "token_version": db_ver,
        })

    return TokenRefreshResponse(
        access_token=new_access_token,
        refresh_token=new_refresh_token,
        token_type="bearer",
    )


@router.post("/reset-password")
async def reset_password(
    req: ResetPasswordRequest,
    admin: Dict[str, Any] = Depends(require_role("admin"))
):
    """Allows administrators to reset a user's password using their Phone Number, Username, or Email."""
    if not req.new_password or len(req.new_password.strip()) < 4:
        raise HTTPException(status_code=400, detail="Naya password kam se kam 4 aksharon ka hona chahiye.")

    identifier = (req.identifier or req.phone or "").strip()
    if not identifier:
        raise HTTPException(status_code=400, detail="Phone number, Username, ya Email darz karein.")

    norm_phone = normalize_phone(identifier)
    ident_lower = identifier.lower()

    with get_db_connection() as conn:
        stmt = select(users_table).where(
            or_(
                users_table.c.phone == identifier,
                users_table.c.phone == norm_phone,
                func.lower(users_table.c.username) == ident_lower,
                func.lower(users_table.c.email) == ident_lower
            )
        )
        row = conn.execute(stmt).fetchone()

        if not row:
            raise HTTPException(
                status_code=404,
                detail="Is Phone number, Username, ya Email se juda koi khata nahi mila."
            )

        hashed = hash_password(req.new_password.strip())
        new_tv = ((row.token_version or 0) if hasattr(row, 'token_version') and row.token_version else 0) + 1
        conn.execute(
            update(users_table).where(users_table.c.id == row.id).values(
                hashed_password=hashed,
                token_version=new_tv
            )
        )
        return {"message": f"{row.name} ke liye password safaltapoorvak reset ho gaya hai. Ab aap login kar sakte hain."}


@router.get("/me", response_model=UserProfile)
async def get_me(user: Dict[str, Any] = Depends(get_current_user)):
    """Returns the currently authenticated user's profile."""
    return UserProfile(**user)


@router.post("/logout")
async def logout_user(request: Request, user: Dict[str, Any] = Depends(get_current_user)):
    """Logs out the user, bumps token_version to revoke all tokens, and records audit trail event."""
    # Bump token_version to invalidate all existing access & refresh tokens for this user
    try:
        bump_token_version(user["id"])
    except Exception:
        pass  # Non-critical: logout should succeed even if version bump fails

    client_ip = request.client.host if (request and request.client) else None
    log_activity(
        action="LOGOUT",
        user_id=user["id"],
        user_name=user["name"],
        user_role=user["role"],
        description=f"User {user['name']} logged out",
        village=user.get("village", ""),
        ip_address=client_ip,
    )
    return {"success": True, "message": "Safaltapoorvak logout ho gaya."}


@router.put("/profile", response_model=UserProfile)
async def update_profile(
    request: Request,
    req: ProfileUpdateRequest,
    user: Dict[str, Any] = Depends(get_current_user)
):
    """Update profile and settings for the authenticated user."""
    update_vals = {}
    with get_db_connection() as conn:
        # Check username uniqueness if changed
        if req.username is not None:
            new_username = req.username.strip().lower()
            if new_username and new_username != (user.get("username") or "").lower():
                if not re.match(r"^[a-z0-9_]{3,20}$", new_username):
                    raise HTTPException(
                        status_code=400,
                        detail="Username 3 se 20 aksharon ka hona chahiye (sirf a-z, 0-9 aur underscore '_' maanya hain)."
                    )
                stmt_exist = select(users_table.c.id).where(
                    and_(func.lower(users_table.c.username) == new_username, users_table.c.id != user["id"])
                )
                if conn.execute(stmt_exist).fetchone():
                    raise HTTPException(status_code=409, detail="Yeh username pehle se kisi aur dwara liya gaya hai.")
                update_vals["username"] = new_username

        # Check email uniqueness if changed
        if req.email is not None:
            new_email = req.email.strip().lower()
            if new_email and new_email != (user.get("email") or "").lower():
                stmt_email = select(users_table.c.id).where(
                    and_(func.lower(users_table.c.email) == new_email, users_table.c.id != user["id"])
                )
                if conn.execute(stmt_email).fetchone():
                    raise HTTPException(status_code=409, detail="Yeh email pehle se kisi aur account me juda hai.")
                update_vals["email"] = new_email
            elif not new_email:
                update_vals["email"] = ""

        if req.name is not None and req.name.strip():
            update_vals["name"] = req.name.strip()
        if req.village is not None:
            if user["role"] == "asha" and req.village.strip() != (user.get("village") or "").strip():
                raise HTTPException(403, "Contact an administrator to change your assigned village.")
            update_vals["village"] = req.village.strip()
        if req.age is not None:
            update_vals["age"] = req.age
        if req.gender is not None:
            update_vals["gender"] = req.gender.strip()
        if req.district is not None:
            update_vals["district"] = req.district.strip()
        if req.state is not None:
            update_vals["state"] = req.state.strip()
        if req.blood_group is not None:
            update_vals["blood_group"] = req.blood_group.strip()
        if req.emergency_contact_name is not None:
            update_vals["emergency_contact_name"] = req.emergency_contact_name.strip()
        if req.emergency_contact_phone is not None:
            update_vals["emergency_contact_phone"] = req.emergency_contact_phone.strip()
        if req.language_preference is not None:
            update_vals["language_preference"] = req.language_preference.strip()
        if req.comorbidities is not None:
            update_vals["comorbidities"] = req.comorbidities.strip()
        if req.allergies is not None:
            update_vals["allergies"] = req.allergies.strip()
        if req.worker_id is not None:
            update_vals["worker_id"] = req.worker_id.strip()
        if req.assigned_phc is not None:
            update_vals["assigned_phc"] = req.assigned_phc.strip()
        if req.abha_id is not None:
            update_vals["abha_id"] = req.abha_id.strip()
        if req.avatar_url is not None:
            update_vals["avatar_url"] = req.avatar_url.strip()
        if req.settings_json is not None:
            incoming_raw = req.settings_json.strip()
            merged_raw = incoming_raw
            try:
                incoming_obj = json.loads(incoming_raw)
                if isinstance(incoming_obj, dict):
                    row_s = conn.execute(
                        select(users_table.c.settings_json).where(users_table.c.id == user["id"])
                    ).fetchone()
                    existing_raw = row_s[0] if row_s else None
                    existing_obj = json.loads(existing_raw) if existing_raw else {}
                    if isinstance(existing_obj, dict):
                        existing_obj.update(incoming_obj)
                        merged_raw = json.dumps(existing_obj, ensure_ascii=False)
            except (TypeError, ValueError):
                pass
            update_vals["settings_json"] = merged_raw

        if update_vals:
            conn.execute(
                update(users_table)
                .where(users_table.c.id == user["id"])
                .values(**update_vals)
            )

        updated_row = conn.execute(select(users_table).where(users_table.c.id == user["id"])).fetchone()
        updated_dict = row_to_dict(updated_row)

    client_ip = request.client.host if (request and request.client) else None
    log_activity(
        action="PROFILE_UPDATE",
        user_id=user["id"],
        user_name=updated_dict["name"],
        user_role=user["role"],
        description=f"Profile updated: {', '.join(update_vals.keys()) if update_vals else 'No changes'}",
        village=updated_dict.get("village", ""),
        ip_address=client_ip,
        metadata={"updated_fields": list(update_vals.keys())}
    )

    return UserProfile(**updated_dict)


@router.post("/change-password")
async def change_password(
    request: Request,
    req: ChangePasswordRequest,
    user: Dict[str, Any] = Depends(get_current_user)
):
    """Change account password by providing the current password."""
    with get_db_connection() as conn:
        stmt = select(users_table).where(users_table.c.id == user["id"])
        row = conn.execute(stmt).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="User not found")

        user_dict = row_to_dict(row)
        if not verify_password(req.old_password, user_dict["hashed_password"]):
            raise HTTPException(status_code=400, detail="Vartamaan (purana) password galat hai.")

        new_hashed = hash_password(req.new_password.strip())
        # Bump token_version to revoke all existing tokens after password change
        new_tv = (user_dict.get("token_version", 0) or 0) + 1
        conn.execute(
            update(users_table)
            .where(users_table.c.id == user["id"])
            .values(hashed_password=new_hashed, token_version=new_tv)
        )

    client_ip = request.client.host if (request and request.client) else None
    log_activity(
        action="PASSWORD_CHANGE",
        user_id=user["id"],
        user_name=user["name"],
        user_role=user["role"],
        description="User successfully changed their password",
        village=user.get("village", ""),
        ip_address=client_ip
    )

    return {"success": True, "message": "Password safaltapoorvak badal diya gaya hai."}


def _find_user_by_identifier(conn, raw_identifier: str):
    """Finds a user by phone, normalized 10-digit phone, email, or username."""
    ident = (raw_identifier or "").strip()
    if not ident:
        return None
    norm_phone = normalize_phone(ident)
    ident_lower = ident.lower()
    stmt = select(users_table).where(
        or_(
            users_table.c.phone == ident,
            users_table.c.phone == norm_phone,
            func.lower(users_table.c.email) == ident_lower,
            func.lower(users_table.c.username) == ident_lower,
        )
    )
    return conn.execute(stmt).fetchone()


def _mask_otp_target(target: str, target_type: str) -> str:
    """Masks an email or mobile number before showing it in public responses."""
    if target_type == "email" and "@" in target:
        local, domain = target.split("@", 1)
        head = local[:2] if len(local) >= 2 else local[:1]
        return f"{head}***@{domain}"
    digits = re.sub(r"[^\d]", "", target or "")[-10:]
    if len(digits) == 10:
        return f"+91 ******{digits[-4:]}"
    return target


def _resolve_existing_user_otp_target(raw_target: str, user_row, prefer_free_email: bool = True):
    """
    Determines the best delivery target/channel for login or password reset OTPs.
    If the user entered a mobile number without a live SMS/push transport and has a
    registered email address, routes to free email OTP automatically.
    """
    if "@" in raw_target:
        return raw_target.lower(), "email"
    caps = get_free_otp_capabilities()
    norm_phone = normalize_phone(raw_target)
    if re.match(r"^[6-9]\d{9}$", norm_phone):
        has_free_push = bool(caps.get("free_mobile_push_ready"))
        if prefer_free_email and caps.get("email_ready") and not has_free_push and getattr(user_row, "email", None):
            return user_row.email.lower(), "email"
        return norm_phone, "sms"
    if getattr(user_row, "email", None):
        return user_row.email.lower(), "email"
    return user_row.phone, "sms"


def _verify_and_mark_otp(conn, raw_target: str, submitted_otp: str, purpose: str, mark_value: int = 1):
    """Validates latest active OTP for any target alias and updates verification/consumed status."""
    cleaned_target = (raw_target or "").strip()
    norm_digits = re.sub(r"[^\d]", "", cleaned_target)[-10:]
    target_candidates = [cleaned_target.lower()]
    if norm_digits:
        target_candidates.append(norm_digits.lower())

    stmt = (
        select(otps_table)
        .where(
            and_(
                otps_table.c.target.in_(list(dict.fromkeys(target_candidates))),
                otps_table.c.purpose == purpose,
            )
        )
        .order_by(otps_table.c.id.desc())
        .limit(1)
    )
    row = conn.execute(stmt).fetchone()
    if not row:
        raise HTTPException(
            status_code=400,
            detail="Koi sakriya OTP anurodh nahi mila. Kripya naya OTP mangwayein."
        )

    if getattr(row, "verified", 0) >= 2:
        raise HTTPException(
            status_code=400,
            detail="Yeh OTP pehle hi upyog ho chuka hai. Suraksha ke liye naya OTP mangwayein."
        )

    now_iso = datetime.now(timezone.utc).isoformat()
    if str(row.expires_at) < now_iso:
        raise HTTPException(
            status_code=400,
            detail="Yeh OTP samapta (expired) ho chuka hai. Kripya naya OTP mangwayein."
        )

    clean_otp = (submitted_otp or "").strip()
    if not hmac.compare_digest(str(row.otp_code), clean_otp):
        raise HTTPException(
            status_code=400,
            detail="Galat OTP code. Kripya 6-digit code dobara janch kar darz karein."
        )

    # Mark matching active alias rows with the new status so they cannot be replayed across identifiers
    conn.execute(
        update(otps_table)
        .where(
            and_(
                otps_table.c.otp_code == str(row.otp_code),
                otps_table.c.purpose == purpose,
                otps_table.c.verified < 2,
            )
        )
        .values(verified=mark_value)
    )
    return row


@router.get("/otp/capabilities")
async def otp_capabilities():
    """Returns which free OTP delivery methods are currently active (no secrets exposed)."""
    return get_free_otp_capabilities()


@router.post("/otp/send", response_model=OtpResponse)
@limiter.limit("3/minute", key_func=get_otp_key)
async def send_otp(request: Request, req: SendOtpRequest):
    """
    Sends a 6-digit OTP to a user's Email (via free Gmail SMTP / Resend / Brevo) or Mobile
    (via free ntfy.sh / Telegram / Fast2SMS — zero Twilio).
    Supports 'register', 'login', and 'reset_password' purposes.
    """
    raw_target = req.target.strip()
    if not raw_target:
        raise HTTPException(status_code=400, detail="Mobile number ya Email darz karein.")

    purpose = (req.purpose or "register").strip().lower()
    if purpose not in ("register", "login", "reset_password"):
        raise HTTPException(status_code=400, detail="Invalid OTP purpose. Use register, login, or reset_password.")

    actual_target = raw_target
    target_type = "email" if "@" in raw_target else "sms"
    aliases_to_store: List[str] = []

    with get_db_connection() as conn:
        if purpose in ("reset_password", "login"):
            user_row = _find_user_by_identifier(conn, raw_target)
            if not user_row:
                raise HTTPException(
                    status_code=404,
                    detail="Is Email, Mobile number ya Username se juda koi khata nahi mila."
                )

            actual_target, target_type = _resolve_existing_user_otp_target(raw_target, user_row)
            aliases_to_store = [actual_target.lower(), raw_target.lower()]
            if getattr(user_row, "phone", None):
                aliases_to_store.append(user_row.phone.lower())
            if getattr(user_row, "email", None):
                aliases_to_store.append(user_row.email.lower())
            if getattr(user_row, "username", None):
                aliases_to_store.append(user_row.username.lower())
        else:
            if target_type == "email":
                actual_target = raw_target.lower()
                if not re.match(r"^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$", actual_target):
                    raise HTTPException(status_code=400, detail="Kripya ek maanya Email/Gmail address darz karein.")
            else:
                actual_target = validate_mobile_number(raw_target)
            aliases_to_store = [actual_target.lower(), raw_target.lower()]

        otp_code = f"{secrets.randbelow(900000) + 100000}"
        expires_at = (datetime.now(timezone.utc) + timedelta(minutes=10)).isoformat()

        for alias in dict.fromkeys(a for a in aliases_to_store if a):
            conn.execute(
                insert(otps_table).values(
                    target=alias,
                    target_type=target_type,
                    otp_code=otp_code,
                    purpose=purpose,
                    expires_at=expires_at,
                    verified=0,
                )
            )

    if target_type == "email":
        notif_res = send_email_otp(to_email=actual_target, otp=otp_code, purpose=purpose)
    else:
        notif_res = send_sms_otp(to_phone=actual_target, otp=otp_code, purpose=purpose)

    # Hard-block dev_otp in production regardless of ENABLE_DEV_OTP_HINT
    is_production = settings.APP_ENV.lower() == "production"
    dev_otp = otp_code if (settings.ENABLE_DEV_OTP_HINT and not is_production) else None

    masked = _mask_otp_target(actual_target, target_type)
    return OtpResponse(
        success=True,
        message=notif_res.get("message", f"OTP {masked} par bhej diya gaya hai."),
        target_type=target_type,
        delivery_channel=notif_res.get("channel"),
        masked_target=masked,
        dev_otp=dev_otp,
    )


@router.post("/otp/verify", response_model=OtpResponse)
@limiter.limit("10/minute")
async def verify_otp(request: Request, req: VerifyOtpRequest):
    """Validates a submitted 6-digit OTP code against the database."""
    with get_db_connection() as conn:
        _verify_and_mark_otp(conn, req.target, req.otp, (req.purpose or "register").strip().lower(), mark_value=1)
        return OtpResponse(
            success=True,
            message="OTP safaltapoorvak verify ho gaya hai."
        )


@router.post("/login-with-otp", response_model=LoginResponse)
@limiter.limit("10/minute")
async def login_with_otp(request: Request, req: LoginWithOtpRequest):
    """
    Passwordless OTP login via Username, Email/Gmail, or 10-digit Mobile Number.
    Consumes the verified OTP (one-time use) and returns JWT access + refresh tokens.
    """
    _enforce_captcha_if_present_or_required(request, req.captcha_id, req.captcha_answer)
    identifier = (req.identifier or "").strip()
    if not identifier:
        raise HTTPException(status_code=400, detail="Username, Email/Gmail ya Mobile Number darz karein.")

    with get_db_connection() as conn:
        _verify_and_mark_otp(conn, identifier, req.otp, "login", mark_value=2)
        user_row = _find_user_by_identifier(conn, identifier)
        if not user_row:
            raise HTTPException(
                status_code=404,
                detail="Is Email, Mobile number ya Username se juda koi khata nahi mila."
            )

        user_dict = row_to_dict(user_row)
        token_ver = user_dict.get("token_version", 0) or 0
        access_token = create_access_token({
            "user_id": user_dict["id"],
            "role": user_dict["role"],
            "token_version": token_ver,
        })
        refresh_token = create_refresh_token({
            "user_id": user_dict["id"],
            "token_version": token_ver,
        })

        client_ip = request.client.host if (request and request.client) else None
        ua = request.headers.get("user-agent", "Unknown") if request else "Unknown"
        log_activity(
            action="LOGIN",
            user_id=user_dict["id"],
            user_name=user_dict["name"],
            user_role=user_dict["role"],
            description=f"User signed in via OTP ({identifier})",
            village=user_dict.get("village", ""),
            ip_address=client_ip,
            metadata={"user_agent": ua[:120], "identifier": identifier, "auth_method": "otp"},
            conn=conn,
        )

        return LoginResponse(
            access_token=access_token,
            refresh_token=refresh_token,
            user=UserProfile(**user_dict),
        )


@router.post("/reset-password-with-otp")
@limiter.limit("5/minute")
async def reset_password_with_otp(request: Request, req: ResetPasswordWithOtpRequest):
    """
    Resets the user's password using a valid OTP, consumes the OTP (single-use),
    and bumps token_version to revoke all prior tokens.
    """
    if not req.new_password or len(req.new_password.strip()) < 6:
        raise HTTPException(status_code=400, detail="Naya password kam se kam 6 aksharon ka hona chahiye.")

    raw_target = req.target.strip()
    with get_db_connection() as conn:
        _verify_and_mark_otp(conn, raw_target, req.otp, "reset_password", mark_value=2)
        user_row = _find_user_by_identifier(conn, raw_target)
        if not user_row:
            raise HTTPException(
                status_code=404,
                detail="Is target se juda user account nahi mila."
            )

        hashed = hash_password(req.new_password.strip())
        new_tv = (user_row.token_version if hasattr(user_row, 'token_version') and user_row.token_version else 0) + 1
        conn.execute(
            update(users_table).where(users_table.c.id == user_row.id).values(
                hashed_password=hashed,
                token_version=new_tv,
            )
        )

        return {
            "success": True,
            "message": f"{user_row.name} ke liye password safaltapoorvak badal diya gaya hai. Ab aap naye password se login kar sakte hain."
        }


@router.get("/google/config")
async def get_google_oauth_config():
    """Returns whether Continue with Google is configured cleanly for Web Identity Services."""
    client_id = (getattr(settings, "GOOGLE_CLIENT_ID", None) or "").strip()
    is_placeholder = any(m in client_id.lower() for m in ("your_", "changeme", "xxxx"))
    active_id = "" if (not client_id or is_placeholder) else client_id
    return {
        "enabled": bool(active_id),
        "client_id": active_id,
    }


@router.post("/google", response_model=LoginResponse)
@limiter.limit("10/minute")
async def continue_with_google(request: Request, req: GoogleAuthRequest):
    """
    Verifies a Google Identity Services ID token JWT and either signs into an existing
    matching email account or creates a new Citizen (Mitra) account seamlessly.
    """
    client_id = (getattr(settings, "GOOGLE_CLIENT_ID", None) or "").strip()
    if not client_id or any(m in client_id.lower() for m in ("your_", "changeme", "xxxx")):
        raise HTTPException(
            status_code=503,
            detail="Google Sign-In ke liye backend .env mein GOOGLE_CLIENT_ID configure karna aavashyak hai."
        )

    try:
        from google.oauth2 import id_token as google_id_token
        from google.auth.transport import requests as google_requests
        idinfo = google_id_token.verify_oauth2_token(
            req.credential.strip(),
            google_requests.Request(),
            client_id,
        )
    except Exception:
        raise HTTPException(
            status_code=401,
            detail="Google credential amanya ya samapt ho gaya hai. Kripya dubara Continue with Google try karein."
        )

    google_email = (idinfo.get("email") or "").strip().lower()
    if not google_email or not idinfo.get("email_verified"):
        raise HTTPException(status_code=400, detail="Google account email verified hona aavashyak hai.")

    google_name = (idinfo.get("name") or google_email.split("@")[0]).strip()[:120]
    google_avatar = (idinfo.get("picture") or "").strip()[:480] or None
    google_sub = re.sub(r"[^a-zA-Z0-9_-]", "", str(idinfo.get("sub") or secrets.token_hex(8)))

    client_ip = request.client.host if (request and request.client) else None
    ua = request.headers.get("user-agent", "Unknown") if request else "Unknown"

    with get_db_connection() as conn:
        existing_row = conn.execute(
            select(users_table).where(func.lower(users_table.c.email) == google_email)
        ).fetchone()

        if existing_row:
            user_dict = row_to_dict(existing_row)
            if google_avatar and not user_dict.get("avatar_url"):
                conn.execute(
                    update(users_table)
                    .where(users_table.c.id == user_dict["id"])
                    .values(avatar_url=google_avatar)
                )
                user_dict["avatar_url"] = google_avatar

            token_ver = user_dict.get("token_version", 0) or 0
            access_token = create_access_token({"user_id": user_dict["id"], "role": user_dict["role"], "token_version": token_ver})
            refresh_token = create_refresh_token({"user_id": user_dict["id"], "token_version": token_ver})

            log_activity(
                action="LOGIN",
                user_id=user_dict["id"],
                user_name=user_dict["name"],
                user_role=user_dict["role"],
                description=f"User signed in via Google ({google_email})",
                village=user_dict.get("village", ""),
                ip_address=client_ip,
                metadata={"user_agent": ua[:120], "auth_method": "google"},
                conn=conn,
            )
            return LoginResponse(
                access_token=access_token,
                refresh_token=refresh_token,
                user=UserProfile(**user_dict),
            )

        # Create a brand-new Citizen account automatically
        suggestions = generate_username_suggestions(google_name, google_name, conn)
        chosen_username = suggestions[0] if suggestions else f"mitra_{secrets.token_hex(3)}"
        synthetic_phone = f"g_{google_sub[:22]}"
        random_hashed = hash_password(secrets.token_urlsafe(24))

        ins = insert(users_table).values(
            name=google_name,
            phone=synthetic_phone,
            hashed_password=random_hashed,
            role="patient",
            village=(req.village or "").strip(),
            username=chosen_username,
            email=google_email,
            avatar_url=google_avatar,
        )
        res = conn.execute(ins)
        new_id = res.inserted_primary_key[0] if res.inserted_primary_key else None
        new_row = conn.execute(select(users_table).where(users_table.c.id == new_id)).fetchone()
        new_user = row_to_dict(new_row)

        log_activity(
            action="REGISTER",
            user_id=new_id,
            user_name=google_name,
            user_role="patient",
            description=f"New account created via Continue with Google ({google_email})",
            village=(req.village or "").strip(),
            ip_address=client_ip,
            metadata={"auth_method": "google", "email": google_email},
            conn=conn,
        )

        access_token = create_access_token({"user_id": new_id, "role": "patient", "token_version": 0})
        refresh_token = create_refresh_token({"user_id": new_id, "token_version": 0})
        return LoginResponse(
            access_token=access_token,
            refresh_token=refresh_token,
            user=UserProfile(**new_user),
        )


