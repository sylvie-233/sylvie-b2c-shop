#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Sylvie B2C Shop 后端端到端冒烟测试（使用 mock 支付/短信/物流）。

用法：
    python scripts/e2e_smoke.py [base_url]
默认 base_url = http://127.0.0.1:8081；需先启动中间件与后端，并已有种子数据。

覆盖：
- 健康检查、公开内容/商品/搜索/营销接口
- 新会员验证码注册登录、地址、领券、购物车、结算预览、下单幂等、模拟支付
- 后台发货、物流、确认收货、积分、评价/追评/点赞/商家回复
- 售后退货退款（部分退款）、仅退款、库存回补、支付退款流水
- 未支付订单取消释放库存、后台改价/备注/关单
- RBAC 越权 403 + 操作日志留痕、库存调整/盘点、营销活动冲突、内容 CRUD、对账导入、发票、商品 CRUD 与删除保护
"""
import json
import random
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8081").rstrip("/")
TZ = timezone(timedelta(hours=8))
RESULTS = []


def call(method, path, body=None, token=None, headers=None, raw=False):
    data = json.dumps(body, ensure_ascii=False).encode("utf-8") if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method)
    if body is not None:
        req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    for k, v in (headers or {}).items():
        req.add_header(k, v)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            payload = resp.read()
            if raw:
                return resp.status, payload, resp.headers
            text = payload.decode("utf-8", errors="replace")
            try:
                return resp.status, json.loads(text)
            except Exception:
                return resp.status, text
    except urllib.error.HTTPError as e:
        text = e.read().decode("utf-8", errors="replace")
        if raw:
            return e.code, text.encode("utf-8"), e.headers
        try:
            return e.code, json.loads(text)
        except Exception:
            return e.code, text


def ok(resp):
    status, body = resp
    return status == 200 and isinstance(body, dict) and body.get("code") == 0


def data(resp):
    status, body = resp
    if isinstance(body, dict):
        return body.get("data")
    return None


def check(name, condition, detail=""):
    RESULTS.append((name, bool(condition), detail))
    if condition:
        print(f"  [PASS] {name}")
    else:
        print(f"  [FAIL] {name} -> {detail}")
    return bool(condition)


def section(title):
    print(f"\n== {title} ==")


def login_admin():
    s, b = call("POST", "/api/admin/auth/login", {"username": "admin", "password": "Admin@123456"})
    if not ok((s, b)):
        raise RuntimeError(f"admin login failed: {s} {b}")
    return b["data"]["accessToken"]


def sms_register_member(mobile):
    s, b = call("POST", "/api/portal/auth/sms-code", {"mobile": mobile, "scene": "login"})
    if not ok((s, b)):
        raise RuntimeError(f"sms-code failed: {s} {b}")
    code = b["data"].get("devCode")
    if not code:
        raise RuntimeError("mock sms did not return devCode")
    s, b = call("POST", "/api/portal/auth/login", {"mobile": mobile, "code": code})
    if not ok((s, b)):
        raise RuntimeError(f"member login failed: {s} {b}")
    return b["data"]["accessToken"], b["data"]["member"]


def main():
    print(f"Target: {BASE}")
    now = datetime.now(TZ)
    stamp = now.strftime("%m%d%H%M%S") + str(random.randint(100, 999))

    # ================= 1. 健康检查与公开接口 =================
    section("健康检查与公开接口")
    s, b = call("GET", "/health/live")
    check("health live", s == 200 and b.get("status") == "UP", str(b))
    s, b = call("GET", "/health/ready")
    check("health ready", s == 200 and b.get("status") == "UP", str(b))

    r = call("GET", "/api/portal/home/floors")
    floors = data(r) or {}
    check("home floors", ok(r) and len(floors.get("floors", [])) >= 5 and "products" in json.dumps(floors, ensure_ascii=False), str(floors)[:120])
    check("home announcements", ok(r) and len(floors.get("announcements", [])) >= 1)

    r = call("GET", "/api/portal/categories/tree")
    cats = data(r)
    check("category tree", ok(r) and isinstance(cats, list) and len(cats) >= 6, str(cats)[:80])

    r = call("GET", "/api/portal/products?page=1&size=5&sort=sales")
    page = data(r)
    check("product list", ok(r) and page and len(page.get("list", [])) > 0 and page.get("total", 0) >= 15, str(page)[:100])

    r = call("GET", "/api/portal/products/1")
    p1 = data(r)
    check("product detail", ok(r) and p1 and len(p1.get("skus", [])) == 6 and len(p1.get("specs", [])) == 2)
    check("product detail fields", ok(r) and p1.get("serviceTags") and p1.get("detailHtml"))
    sku1 = p1["skus"][0]

    r = call("GET", "/api/portal/products/9")
    p9 = data(r)
    check("activity price injected", ok(r) and any(k.get("activityPrice") for k in p9.get("skus", [])))
    sku9 = next(k for k in p9["skus"] if k.get("activityPrice"))

    r = call("GET", "/api/portal/search/hot")
    check("hot keywords", ok(r) and len(data(r) or []) >= 3)
    r = call("GET", "/api/portal/search/suggest?keyword=" + urllib.parse.quote("小米"))
    check("search suggest", ok(r) and len(data(r) or []) >= 1)
    r = call("GET", "/api/portal/products?keyword=" + urllib.parse.quote("笔记本"))
    check("search products", ok(r) and len((data(r) or {}).get("list", [])) >= 1)

    r = call("GET", "/api/portal/activities")
    acts = data(r)
    check("activities", ok(r) and len(acts) >= 4 and any(a.get("ruleJson") for a in acts))
    r = call("GET", "/api/portal/topics/new-arrivals")
    check("topic page", ok(r) and len((data(r) or {}).get("floors", [])) >= 2)
    r = call("GET", "/api/portal/announcements")
    check("announcements", ok(r) and len(data(r) or []) >= 1)
    r = call("GET", "/api/portal/help/categories")
    hcats = data(r)
    check("help categories", ok(r) and len(hcats or []) >= 4)
    r = call("GET", "/api/portal/help/articles?page=1&size=5")
    check("help articles", ok(r) and len((data(r) or {}).get("list", [])) >= 1)
    r = call("GET", "/api/portal/dicts/after_sale_reason")
    check("public dict", ok(r) and len(data(r) or []) >= 4)
    r = call("GET", "/api/portal/products/1/reviews")
    check("product reviews summary", ok(r) and "summary" in (data(r) or {}))

    # ================= 2. 后台登录与基础只读 =================
    section("管理后台登录与只读接口")
    at = login_admin()
    r = call("GET", "/api/admin/auth/me", token=at)
    me = data(r)
    check("admin me", ok(r) and me.get("isSuper") and len(me.get("menus", [])) >= 10 and len(me.get("permissions", [])) >= 70)
    r = call("GET", "/api/admin/roles", token=at)
    check("admin roles", ok(r) and len(data(r) or []) == 5)
    r = call("GET", "/api/admin/permissions/tree", token=at)
    check("permission tree", ok(r) and len(data(r) or []) >= 10)
    r = call("GET", "/api/admin/settings", token=at)
    check("settings", ok(r) and len(data(r) or []) >= 20)
    r = call("GET", "/api/admin/dicts", token=at)
    check("dicts", ok(r) and len(data(r) or []) >= 5)
    r = call("GET", "/api/admin/products?page=1&size=5", token=at)
    check("admin product list", ok(r) and len((data(r) or {}).get("list", [])) == 5)
    r = call("GET", "/api/admin/inventory/stocks?page=1&size=5", token=at)
    check("admin inventory stocks", ok(r) and len((data(r) or {}).get("list", [])) == 5)
    r = call("GET", "/api/admin/reports/dashboard?days=7", token=at)
    dash = data(r)
    check("dashboard", ok(r) and "metrics" in (dash or {}) and len(dash.get("trend", [])) == 7)
    r = call("GET", "/api/admin/reports/inventory", token=at)
    check("inventory report", ok(r) and "turnoverDays" in (data(r) or {}))
    r = call("GET", "/api/admin/marketing/stats", token=at)
    check("marketing stats", ok(r) and len(data(r) or []) >= 4)
    r = call("GET", "/api/admin/finance/summary", token=at)
    check("finance summary", ok(r) and "totals" in (data(r) or {}))

    # ================= 3. 新会员注册、地址、领券 =================
    section("新会员注册登录 / 地址 / 领券")
    mobile = "139" + stamp[-8:]
    mt, member = sms_register_member(mobile)
    check("sms auto-register", member.get("mobile") == mobile)
    r = call("GET", "/api/portal/auth/me", token=mt)
    check("member me", ok(r) and data(r).get("mobile") == mobile)

    addr_body = {
        "receiverName": "冒烟测试", "receiverPhone": mobile, "province": "上海市", "city": "上海市",
        "district": "浦东新区", "detailAddress": "世纪大道 200 号", "postalCode": "200120", "tag": "家", "isDefault": True,
    }
    r = call("POST", "/api/portal/member/addresses", addr_body, token=mt)
    addr = data(r) or {}
    check("create address", ok(r) and addr.get("id") and addr.get("isDefault") is True)
    addr_id = addr.get("id")

    r = call("GET", "/api/portal/coupons/available")
    avail = data(r) or []
    coupon = next((c for c in avail if c.get("canClaim")), None)
    record_id = None
    if coupon:
        r = call("POST", f"/api/portal/coupons/{coupon['id']}/claim", {}, token=mt)
        rec = data(r) or {}
        record_id = rec.get("id")
        check("claim coupon", ok(r) and record_id is not None, str(rec)[:120])
    else:
        check("claim coupon (none available)", True, "所有券已达领取上限，跳过")

    # ================= 4. 购物车 -> 结算 -> 下单幂等 -> 模拟支付 =================
    section("购物车 / 结算 / 下单 / 支付")
    r = call("POST", "/api/portal/cart/items", {"skuId": sku1["id"], "quantity": 1}, token=mt)
    cart = data(r) or {}
    check("cart add", ok(r) and len(cart.get("items", [])) == 1)
    cart_id = cart["items"][0]["id"]

    preview_req = {"cartItemIds": [cart_id], "addressId": addr_id, "couponRecordId": record_id, "usePoints": False}
    r = call("POST", "/api/portal/checkout/preview", preview_req, token=mt)
    pv = data(r) or {}
    check("checkout preview", ok(r) and pv.get("items") and pv.get("payAmount", "0") != "0.00", str(pv)[:100])
    expected_goods = pv.get("goodsAmount")
    expected_pay = pv.get("payAmount")
    check("preview address selected", pv.get("addressId") == addr_id and pv.get("needAddress") is False)

    idem = str(uuid.uuid4())
    order_req = {"addressId": addr_id, "cartItemIds": [cart_id], "couponRecordId": record_id, "usePoints": False, "remark": "e2e smoke"}
    r = call("POST", "/api/portal/orders", order_req, token=mt, headers={"Idempotency-Key": idem})
    created = data(r) or {}
    order_no = created.get("orderNo")
    check("create order", ok(r) and order_no and created.get("payAmount") == expected_pay, str(created))
    r2 = call("POST", "/api/portal/orders", order_req, token=mt, headers={"Idempotency-Key": idem})
    check("idempotent repeat", ok(r2) and (data(r2) or {}).get("orderNo") == order_no and (data(r2) or {}).get("idempotent") is True)

    r = call("GET", f"/api/portal/products/1")
    stock_after_pay_baseline = next(k for k in data(r)["skus"] if k["id"] == sku1["id"])["stockAvailable"]
    check("stock reserved after order", stock_after_pay_baseline == sku1["stockAvailable"] - 1, f"{sku1['stockAvailable']} -> {stock_after_pay_baseline}")

    r = call("GET", f"/api/portal/orders/{order_no}", token=mt)
    od = data(r) or {}
    item_id = od["items"][0]["id"]
    check("order detail unpaid", ok(r) and od.get("orderStatus") == 0 and od.get("payStatus") == 0 and len(od.get("items", [])) == 1)

    r = call("POST", "/api/portal/payments", {"orderNo": order_no, "channel": 1, "tradeType": 0}, token=mt)
    pay = data(r) or {}
    check("create payment", ok(r) and pay.get("paymentNo") and pay.get("mock") is True, str(pay)[:120])
    payment_no = pay.get("paymentNo")
    r = call("POST", f"/api/portal/payments/{payment_no}/mock-pay", {}, token=mt)
    check("mock pay", ok(r) and (data(r) or {}).get("status") == 1)

    paid = False
    for _ in range(15):
        r = call("GET", f"/api/portal/orders/{order_no}", token=mt)
        od = data(r) or {}
        if od.get("orderStatus") == 1:
            paid = True
            break
        time.sleep(0.5)
    check("order paid via outbox", paid and od.get("payStatus") == 1 and od.get("paidAt"), str(od)[:100])
    check("payment linked in order detail", bool(od.get("payment") and od["payment"].get("status") == 1))

    r = call("GET", "/api/portal/products/1")
    stock_after_pay = next(k for k in data(r)["skus"] if k["id"] == sku1["id"])["stockAvailable"]
    check("stock confirmed after pay", stock_after_pay == sku1["stockAvailable"] - 1, f"stock={stock_after_pay}")

    titles = []
    for _ in range(8):
        r = call("GET", "/api/portal/member/messages", token=mt)
        titles = [m["title"] for m in (data(r) or {}).get("list", [])]
        if "订单提交成功" in titles and "支付成功" in titles:
            break
        time.sleep(0.4)
    check("notifications created", "订单提交成功" in titles and "支付成功" in titles, str(titles))

    # ================= 5. 后台发货 -> 物流 -> 确认收货 -> 积分 =================
    section("发货 / 物流 / 确认收货 / 积分")
    r = call("GET", f"/api/admin/orders/{order_no}", token=at)
    check("admin order detail", ok(r) and (data(r) or {}).get("orderNo") == order_no)
    r = call("GET", f"/api/admin/orders?orderNo={order_no}&page=1&size=5", token=at)
    check("admin order list filter", ok(r) and (data(r) or {}).get("total") == 1 and (data(r) or {}).get("list", [{}])[0].get("orderNo") == order_no, str(data(r))[:120])
    r = call("POST", f"/api/admin/orders/{order_no}/remark", {"remark": "smoke 商家备注"}, token=at)
    check("admin order remark", ok(r))

    tracking = "SF" + stamp + "01"
    r = call("POST", f"/api/admin/orders/{order_no}/deliver", {
        "expressCompanyCode": "SF", "expressCompanyName": "顺丰速运", "trackingNo": tracking, "remark": "smoke 发货"
    }, token=at)
    check("admin deliver", ok(r) and (data(r) or {}).get("orderStatus") == 2, str(data(r))[:100])
    r = call("GET", f"/api/portal/orders/{order_no}/logistics", token=mt)
    logi = data(r) or {}
    check("logistics track", ok(r) and logi.get("delivered") and logi.get("trackingNo") == tracking and len(logi.get("traces", [])) >= 3)
    r = call("POST", f"/api/portal/orders/{order_no}/extend-receipt", {}, token=mt)
    check("extend receipt", ok(r))

    points_before = (data(call("GET", "/api/portal/member/points", token=mt)) or {}).get("balance", 0)
    r = call("POST", f"/api/portal/orders/{order_no}/confirm", {}, token=mt)
    check("confirm receipt", ok(r))
    r = call("GET", f"/api/portal/orders/{order_no}", token=mt)
    check("order completed", ok(r) and (data(r) or {}).get("orderStatus") == 3)
    points_after = (data(call("GET", "/api/portal/member/points", token=mt)) or {}).get("balance", 0)
    check("points granted on confirm", points_after > points_before, f"{points_before} -> {points_after}")

    # ================= 6. 评价 / 追评 / 点赞 / 商家回复 =================
    section("评价与互动")
    r = call("POST", "/api/portal/reviews", {
        "orderItemId": item_id, "rating": 5, "content": "冒烟测试：物流很快，手机手感很好！", "images": [], "isAnonymous": False
    }, token=mt)
    review_id = (data(r) or {}).get("id")
    check("create review", ok(r) and review_id, str(data(r)))
    r = call("GET", "/api/portal/products/1/reviews")
    rev = data(r) or {}
    check("review visible", ok(r) and rev.get("page", {}).get("total", 0) >= 1 and rev.get("summary", {}).get("goodRate"))
    if review_id:
        r = call("POST", f"/api/portal/reviews/{review_id}/like", {}, token=mt)
        check("like review", ok(r) and (data(r) or {}).get("liked") is True)
        r = call("POST", f"/api/portal/reviews/{review_id}/append", {"content": "追评：用了一周依然流畅。", "images": []}, token=mt)
        check("append review", ok(r))
        r = call("POST", f"/api/admin/reviews/{review_id}/reply", {"content": "感谢您的支持！"}, token=at)
        check("admin reply review", ok(r))
        r = call("GET", "/api/portal/products/1/reviews")
        rv = next((x for x in (data(r) or {}).get("page", {}).get("list", []) if x["id"] == review_id), {})
        check("review append & reply shown", rv.get("appendContent") and rv.get("merchantReply"))

    # ================= 7. 售后退货退款（部分） =================
    section("售后退货退款")
    refund_amount = "1000.00"
    r = call("POST", "/api/portal/after-sales", {
        "orderNo": order_no, "orderItemId": item_id, "type": 1, "reasonCode": "quality", "reasonText": "质量问题",
        "description": "冒烟测试：屏幕划痕", "images": [], "quantity": 1, "applyAmount": refund_amount,
    }, token=mt)
    asno = (data(r) or {}).get("afterSaleNo")
    check("apply after-sale (return)", ok(r) and asno, str(data(r))[:100])
    r = call("POST", f"/api/admin/after-sales/{asno}/audit", {"approved": True, "approvedAmount": refund_amount}, token=at)
    check("audit approve", ok(r) and (data(r) or {}).get("status") == 1)
    r = call("POST", f"/api/portal/after-sales/{asno}/ship-back", {"companyName": "顺丰速运", "trackingNo": "RT" + stamp}, token=mt)
    check("ship back", ok(r) and (data(r) or {}).get("status") == 2)
    r = call("POST", f"/api/admin/after-sales/{asno}/confirm-receipt", {"received": True, "remark": "入库完成"}, token=at)
    done = data(r) or {}
    check("confirm receipt & refund", ok(r) and done.get("status") == 5 and done.get("refundAmount") == refund_amount, str(done)[:120])
    r = call("GET", f"/api/portal/orders/{order_no}", token=mt)
    od2 = data(r) or {}
    check("order partial refund state", ok(r) and od2.get("payStatus") == 3 and od2.get("refundedAmount") == refund_amount and od2.get("items", [{}])[0].get("refundedQty") == 1)
    r = call("GET", "/api/portal/products/1")
    stock_restored = next(k for k in data(r)["skus"] if k["id"] == sku1["id"])["stockAvailable"]
    check("stock restored after return", stock_restored == sku1["stockAvailable"], f"stock={stock_restored}")
    r = call("GET", f"/api/admin/finance/refunds?orderNo={order_no}", token=at)
    refunds = (data(r) or {}).get("list", [])
    check("refund record", ok(r) and any(x.get("afterSaleNo") == asno and x.get("status") == 2 for x in refunds), str(refunds)[:100])

    # ================= 8. 仅退款流程 + 取消未支付订单 =================
    section("仅退款 / 取消订单 / 活动价")
    r = call("POST", "/api/portal/orders", {"addressId": addr_id, "items": [{"skuId": sku9["id"], "quantity": 1}]}, token=mt,
             headers={"Idempotency-Key": str(uuid.uuid4())})
    no_refund = (data(r) or {}).get("orderNo")
    pay_refund = (data(r) or {}).get("payAmount")
    check("activity order created", ok(r) and no_refund and pay_refund == sku9["effectivePrice"], f"{no_refund} pay={pay_refund}")
    r = call("POST", "/api/portal/payments", {"orderNo": no_refund, "channel": 1, "tradeType": 0}, token=mt)
    p2no = (data(r) or {}).get("paymentNo")
    call("POST", f"/api/portal/payments/{p2no}/mock-pay", {}, token=mt)
    for _ in range(15):
        od = data(call("GET", f"/api/portal/orders/{no_refund}", token=mt)) or {}
        if od.get("orderStatus") == 1:
            break
        time.sleep(0.5)
    item2 = od["items"][0]["id"]
    r = call("POST", "/api/portal/after-sales", {
        "orderNo": no_refund, "orderItemId": item2, "type": 0, "reasonCode": "not_want", "reasonText": "不想要了",
        "description": "仅退款", "images": [], "quantity": 1, "applyAmount": pay_refund,
    }, token=mt)
    asno2 = (data(r) or {}).get("afterSaleNo")
    r = call("POST", f"/api/admin/after-sales/{asno2}/audit", {"approved": True}, token=at)
    check("only-refund auto completes", ok(r) and (data(r) or {}).get("status") == 5 and (data(r) or {}).get("refundAmount") == pay_refund, str(data(r))[:100])
    od3 = data(call("GET", f"/api/portal/orders/{no_refund}", token=mt)) or {}
    check("order cancelled after only-refund", od3.get("orderStatus") == 4 and od3.get("payStatus") == 2)

    # cancel unpaid order releases stock
    r = call("GET", "/api/portal/products/2")
    sku2 = data(r)["skus"][0]
    stock2_before = sku2["stockAvailable"]
    r = call("POST", "/api/portal/orders", {"addressId": addr_id, "items": [{"skuId": sku2["id"], "quantity": 2}]}, token=mt,
             headers={"Idempotency-Key": str(uuid.uuid4())})
    no_cancel = (data(r) or {}).get("orderNo")
    stock2_reserved = next(k for k in data(call("GET", "/api/portal/products/2"))["skus"] if k["id"] == sku2["id"])["stockAvailable"]
    check("stock reserved on unpaid order", stock2_reserved == stock2_before - 2, f"{stock2_before}->{stock2_reserved}")
    r = call("POST", f"/api/portal/orders/{no_cancel}/cancel", {"reason": "冒烟测试取消"}, token=mt)
    check("cancel unpaid order", ok(r))
    stock2_released = next(k for k in data(call("GET", "/api/portal/products/2"))["skus"] if k["id"] == sku2["id"])["stockAvailable"]
    check("stock released on cancel", stock2_released == stock2_before, f"stock={stock2_released}")

    # ================= 9. RBAC 越权 403 + 日志 + 管理员 CRUD =================
    section("RBAC 权限与操作日志")
    roles = data(call("GET", "/api/admin/roles", token=at)) or []
    svc_role = next(r for r in roles if r["code"] == "service")
    cs_username = "cs_" + stamp[-6:]
    r = call("POST", "/api/admin/admins", {
        "username": cs_username, "password": "Cs@123456", "nickname": "客服冒烟", "mobile": "1390000" + str(random.randint(1000, 9999)),
        "email": "cs@smoke.test", "roleIds": [svc_role["id"]], "remark": "smoke",
    }, token=at)
    cs_id = (data(r) or {}).get("id")
    check("create service admin", ok(r) and cs_id, str(data(r))[:100])
    r = call("POST", "/api/admin/auth/login", {"username": cs_username, "password": "Cs@123456"})
    cs_token = (data(r) or {}).get("accessToken")
    check("service admin login", ok(r) and cs_token)
    r = call("POST", f"/api/admin/after-sales/{asno}/refund", {"amount": "1.00"}, token=cs_token)
    check("service refund forbidden 403", r[0] == 403 and isinstance(r[1], dict) and r[1].get("code") == 20003, str(r)[:100])
    r = call("POST", f"/api/admin/orders/{order_no}/price", {"payAmount": "1.00", "reason": "x"}, token=cs_token)
    check("service price forbidden 403", r[0] == 403)
    r = call("GET", "/api/admin/orders?page=1&size=2", token=cs_token)
    check("service can view orders", ok(r))
    r = call("GET", "/api/admin/logs?keyword=" + urllib.parse.quote("无权限") + "&page=1&size=10", token=at)
    logs = (data(r) or {}).get("list", [])
    check("denied attempts logged", ok(r) and any(l.get("adminName") == cs_username and l.get("result") == 1 for l in logs), str(logs)[:100])
    r = call("DELETE", f"/api/admin/admins/{cs_id}", token=at)
    check("delete service admin", ok(r))

    # ================= 10. 库存调整与盘点 =================
    section("库存调整与盘点")
    r = call("POST", "/api/admin/inventory/stocks/adjust", {"skuId": 3, "changeType": 0, "quantity": 2, "reason": "smoke 入库"}, token=at)
    after_in = (data(r) or {}).get("stock")
    check("inventory stock in", ok(r) and after_in, str(data(r))[:100])
    r = call("POST", "/api/admin/inventory/stocks/adjust", {"skuId": 3, "changeType": 1, "quantity": 2, "reason": "smoke 出库"}, token=at)
    after_out = (data(r) or {}).get("stock")
    check("inventory stock out", ok(r) and after_out == after_in - 2, f"{after_in}->{after_out}")
    r = call("GET", "/api/admin/inventory/logs?skuId=3&page=1&size=3", token=at)
    check("inventory logs", ok(r) and len((data(r) or {}).get("list", [])) >= 2)
    r = call("POST", "/api/admin/inventory/stocktakes", {"skuIds": [3]}, token=at)
    st = data(r) or {}
    st_id = st.get("id")
    check("create stocktake", ok(r) and st_id and len(st.get("items", [])) == 1)
    if st_id:
        item = st["items"][0]
        r = call("PUT", f"/api/admin/inventory/stocktakes/{st_id}/items", {"items": [{"itemId": item["id"], "actualStock": item["systemStock"]}]}, token=at)
        check("stocktake entry", ok(r))
        r = call("POST", f"/api/admin/inventory/stocktakes/{st_id}/finish", {}, token=at)
        check("stocktake finish", ok(r) and (data(r) or {}).get("status") == 1)

    # ================= 11. 营销：券发放 / 活动冲突 =================
    section("营销管理")
    r = call("POST", "/api/admin/coupons", {
        "name": "冒烟测试券" + stamp[-4:], "type": 0, "amount": "10.00", "discountRate": "1.000000",
        "maxDiscountAmount": "0.00", "minAmount": "100.00", "scopeType": 0, "scopeIds": [], "validType": 1,
        "validDays": 7, "totalCount": 50, "perUserLimit": 1, "isPublic": 0, "status": 1, "description": "smoke",
    }, token=at)
    cid = (data(r) or {}).get("id")
    check("create coupon", ok(r) and cid)
    if cid:
        r = call("POST", f"/api/admin/coupons/{cid}/grant", {"mobiles": [mobile, "13000000000"]}, token=at)
        grant = data(r) or {}
        check("grant coupon", ok(r) and grant.get("grantedCount") == 1 and grant.get("skippedCount") == 1, str(grant))
        r = call("POST", f"/api/admin/coupons/{cid}/invalidate", {"reason": "smoke"}, token=at)
        check("invalidate coupon", ok(r) and (data(r) or {}).get("status") == 2)

    # activity conflict on SKU participating in seeded campaign
    r = call("POST", "/api/admin/activities", {
        "name": "冒烟冲突活动", "type": 0,
        "startAt": (now - timedelta(days=1)).isoformat(), "endAt": (now + timedelta(days=7)).isoformat(),
        "description": "conflict", "ruleJson": "", "limitPerUser": 0, "scopeType": 2, "coverUrl": "", "sort": 1, "status": 0,
        "items": [{"productId": 9, "skuId": sku9["id"], "activityPrice": 550.00, "activityStock": 5, "limitPerUser": 1, "sort": 1}],
    }, token=at)
    check("activity conflict 409", r[0] == 409 and isinstance(r[1], dict) and r[1].get("code") == 70012, str(r)[:100])

    # ================= 12. 内容 / 对账 / 发票 / 商品 CRUD / 导出 =================
    section("内容 / 财务 / 商品 CRUD")
    r = call("POST", "/api/admin/announcements", {"title": "冒烟公告" + stamp[-4:], "content": "<p>测试</p>", "isTop": False, "status": 0}, token=at)
    ann_id = (data(r) or {}).get("id")
    check("create announcement", ok(r) and ann_id)
    if ann_id:
        r = call("DELETE", f"/api/admin/announcements/{ann_id}", token=at)
        check("delete announcement", ok(r))
    r = call("POST", "/api/admin/floors", {"name": "坏楼层", "type": 99, "sort": 99, "configJson": "bad", "status": 0}, token=at)
    check("invalid floor rejected", r[0] == 400, str(r)[:80])

    # bill import (channel 1) with matched + unknown row
    pno = (od.get("payment") or {}).get("paymentNo") or ""
    csv_lines = "渠道交易号,支付单号,金额,类型,交易时间\n"
    if pno:
        csv_lines += f"MOCKTX{pno},{pno},{(od.get('payment') or {}).get('amount', '0.00')},收款,{now.strftime('%Y-%m-%d %H:%M:%S')}\n"
    csv_lines += "UNKNOWN_SMOKE_TX,,88.88,收款,2026-12-19 10:00:00\n"
    r = call("POST", "/api/admin/finance/bills/import", {
        "channel": 1, "billDate": now.strftime("%Y-%m-%d"), "fileName": "smoke_bill.csv", "content": csv_lines,
    }, token=at)
    bill_res = data(r) or {}
    check("bill import & diff", ok(r) and bill_res.get("bill", {}).get("diffCount", 0) >= 1, str(bill_res)[:120])

    # invoice on the first completed order (this smoke run's order)
    r = call("POST", f"/api/portal/orders/{order_no}/invoice", {"type": 1, "title": "冒烟测试", "email": "smoke@test.com"}, token=mt)
    inv = data(r) or {}
    check("apply invoice", ok(r) and inv.get("invoiceNo") and inv.get("status") == 0, str(inv)[:100])
    if inv.get("id"):
        r = call("PUT", f"/api/admin/finance/invoices/{inv['id']}/issue", {"remark": "smoke 开票"}, token=at)
        check("issue invoice", ok(r) and (data(r) or {}).get("status") == 1)
        r = call("PUT", f"/api/admin/finance/invoices/{inv['id']}/red-flush", {"remark": "smoke 红冲"}, token=at)
        check("red flush invoice", ok(r) and (data(r) or {}).get("status") == 2)

    # product CRUD
    pname = "冒烟测试商品" + stamp[-5:]
    skucode = "SKU-SMOKE-" + stamp[-6:]
    prod_body = {
        "name": pname, "subtitle": "自动化测试", "categoryId": 9, "brandId": 1, "unit": "件", "weight": "0.500",
        "mainImage": "/media/products/phone-black.svg", "videoUrl": "", "serviceTags": ["7天无理由"],
        "detailHtml": "<p>测试</p>", "detailImages": [], "isNew": True, "isHot": False, "isRecommend": False, "sort": 1, "status": 1,
        "specs": [{"name": "颜色", "values": ["曜石黑"]}],
        "skus": [{
            "skuCode": skucode, "name": "曜石黑", "specValues": {"颜色": "曜石黑"}, "price": "99.00", "marketPrice": "109.00",
            "memberPrice": "95.00", "costPrice": "50.00", "weight": "0.500", "barcode": "", "imageUrl": "/media/products/phone-black.svg",
            "perUserLimit": 0, "status": 1, "sort": 1, "initialStock": 10,
        }],
        "attributes": [],
    }
    r = call("POST", "/api/admin/products", prod_body, token=at)
    new_pid = (data(r) or {}).get("id")
    check("create product", ok(r) and new_pid, str(data(r))[:100])
    if new_pid:
        r = call("GET", "/api/admin/inventory/stocks?keyword=" + urllib.parse.quote(skucode) + "&page=1&size=5", token=at)
        rows = (data(r) or {}).get("list", [])
        check("new sku stock initialized", ok(r) and len(rows) == 1 and rows[0].get("stock") == 10, str(rows)[:100])
        r = call("POST", f"/api/admin/products/{new_pid}/publish", {"publish": False}, token=at)
        check("unpublish product", ok(r) and (data(r) or {}).get("status") == 0)
        r = call("POST", f"/api/admin/products/{new_pid}/copy", {}, token=at)
        copy_id = (data(r) or {}).get("id")
        check("copy product", ok(r) and copy_id and copy_id != new_pid)
        r = call("DELETE", f"/api/admin/products/{new_pid}", token=at)
        check("delete product without orders", ok(r))
        if copy_id:
            call("DELETE", f"/api/admin/products/{copy_id}", token=at)
    r = call("DELETE", "/api/admin/products/1", token=at)
    check("delete product with orders rejected", r[0] == 409 and isinstance(r[1], dict) and r[1].get("code") == 30006, str(r)[:100])

    s, payload, headers = call("GET", "/api/admin/orders/export?page=1&size=50", token=at, raw=True)
    check("orders export CSV", s == 200 and "text/csv" in (headers.get("content-type") or "") and payload.startswith(b"\xef\xbb\xbf") and order_no.encode("utf-8") in payload, f"{s} {headers.get('content-type')} {len(payload)}")

    # ================= summary =================
    passed = sum(1 for _, c, _ in RESULTS if c)
    failed = [(n, d) for n, c, d in RESULTS if not c]
    print(f"\n====================\nRESULT: {passed}/{len(RESULTS)} passed, {len(failed)} failed")
    for n, d in failed:
        print(f"  FAILED: {n} -> {d}")
    return 0 if not failed else 1


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        print(f"\nFATAL: {exc}")
        import traceback
        traceback.print_exc()
        sys.exit(2)
