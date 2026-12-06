"""Mock engine: rule-based categorizer, template drafts, mock RAG.

EXPLICIT DEMO ONLY (MAILROOM_MODE=mock). This engine exists so the app
can be shown without API keys. It is NEVER wired into the live path:
live mode raises a clear setup error instead of silently substituting
these template results.

The demo business is Maison Nour, a fictional home-goods shop in
Casablanca (ceramics, tableware, textiles). Emails are written in
French, English and Moroccan French/Arabic mix, matching the roadmap's
FR/EN/AR target. The knowledge base lives in backend/demo_kb/ and is
seeded only in mock mode.
"""
import re
from datetime import datetime, timedelta, timezone

from . import kb
from .db import connect, utcnow_iso

CATEGORIES = [
    "product_enquiry",
    "customer_complaint",
    "customer_feedback",
    "unrelated",
]

# Order matters: unrelated first (spam must not be mistaken for a product
# question), then complaint, then feedback, then product enquiry.
_UNRELATED = [
    "lottery", "won a prize", "you won", "prize", "crypto", "bitcoin",
    "casino", "investment opportunity", "double your money", "viagra",
    "inheritance", "claim your reward",
]
_COMPLAINT = [
    # English
    "refund", "broken", "damaged", "unacceptable", "angry", "disappointed",
    "terrible", "complaint", "frustrated", "still waiting", "not delivered",
    "never arrived", "late", "delay", "wrong item", "missing",
    # French
    "remboursement", "rembourse", "cassé", "cassée", "casse", "abîmé",
    "abime", "inacceptable", "déçu", "decue", "en retard", "toujours pas",
    "toujours rien", "rien reçu", "pas livré", "pas livree", "colis perdu",
    # Arabic / Darija
    "مكسور", "تأخر", "ما وصل", "مشكل", "غاضب",
]
_FEEDBACK = [
    "suggestion", "suggest", "would love", "please add", "feature request",
    "feedback", "it would be great", "idea", "improve", "wish",
    "bravo", "féliciter", "feliciter", "félicitations", "felicitations",
    "continuez", "j'adore",
    # Arabic
    "اقتراح",
]
_PRODUCT = [
    "pricing", "price", "cost", "how much", "delivery", "shipping",
    "ship", "stock", "available", "product", "products", "order status",
    "how long", "question",
    "livraison", "frais", "combien", "coûte", "coute", "prix", "délai",
    "delai", "disponible", "commande", "produit", "retour", "tarif",
    "توصيل", "ثمن", "شحال", "طلبية", "منتج",
]


def _contains(text: str, keywords: list[str]) -> bool:
    return any(k in text for k in keywords)


def categorize(text: str) -> str:
    """Rule-based categorizer. Returns one of the 4 categories."""
    t = (text or "").lower()
    if _contains(t, _UNRELATED):
        return "unrelated"
    if _contains(t, _COMPLAINT):
        return "customer_complaint"
    if _contains(t, _FEEDBACK):
        return "customer_feedback"
    if _contains(t, _PRODUCT):
        return "product_enquiry"
    return "product_enquiry"


def _sender_name(sender: str) -> str:
    local = (sender or "").split("@")[0]
    local = re.sub(r"[._\-+]+", " ", local).strip()
    return local.title() if local else "Customer"


def _lang(text: str) -> str:
    """Approximate the customer's language: 'fr' or 'en'.

    Darija is written in Latin script in this demo and usually mixed
    with French, so it resolves to French — which is how the shop
    answers in Casablanca.
    """
    t = (text or "").lower()
    english = sum(
        w in t for w in (
            "hello", "thanks", "thank you", "would", "ship", "shipping",
            "delivery", "order", "love", "please", "your",
        )
    )
    french = sum(
        w in t for w in (
            "bonjour", "merci", "cordialement", "commande", "livraison",
            "je ", "j'", "vous", "svp", "féliciter",
        )
    )
    return "en" if english > french else "fr"


def _order_number(body: str) -> str:
    match = re.search(r"#\s*(\d+)", body or "")
    return match.group(1) if match else ""


def _product_answer(body: str, subject: str, lang: str) -> str:
    """Canned answer per intent. The facts mirror demo_kb/*.txt."""
    t = f"{subject} {body}".lower()
    if _contains(t, ("livraison", "délai", "delai", "frais", "ship",
                     "delivery", "shipping", "colis")):
        if lang == "en":
            return (
                "In Morocco, delivery takes 2-4 business days and costs "
                "40 MAD, free on orders over 500 MAD. In Casablanca we "
                "deliver Monday to Saturday, 9am-6pm. For France and "
                "Europe, allow 5-8 business days (120 MAD). A tracking "
                "number is emailed as soon as your parcel ships."
            )
        return (
            "Au Maroc, la livraison prend 2 à 4 jours ouvrés et coûte "
            "40 MAD, offerte dès 500 MAD d'achat. À Casablanca, nous "
            "livrons du lundi au samedi, de 9h à 18h. Pour la France et "
            "l'Europe, comptez 5 à 8 jours ouvrés (120 MAD). Un e-mail "
            "avec le numéro de suivi vous est envoyé dès l'expédition."
        )
    if _contains(t, ("retour", "return", "remboursement", "refund")):
        if lang == "en":
            return (
                "You have 14 days after delivery to return an unused item "
                "in its original packaging. If an item arrived damaged, "
                "email a photo to support@maisonnour.ma within 48 hours: "
                "we will arrange a replacement or a refund, whichever you "
                "prefer. Refunds are processed within 5-7 business days."
            )
        return (
            "Vous disposez de 14 jours après réception pour retourner un "
            "article non utilisé dans son emballage d'origine. Si un "
            "article est arrivé cassé, envoyez-nous une photo à "
            "support@maisonnour.ma sous 48 h : nous procéderons à un "
            "remplacement ou à un remboursement, à votre choix. Le "
            "remboursement est traité sous 5 à 7 jours ouvrés."
        )
    if _contains(t, ("prix", "price", "combien", "coûte", "coute", "cost",
                     "how much", "tarif")):
        if lang == "en":
            return (
                "The Atlas vase is 320 MAD, the Tafraout table 1,200 MAD, "
                "the Essaouira throw 450 MAD and the set of 6 bowls 280 MAD. "
                "Every piece is handmade. Stock is updated every morning; "
                "I can confirm availability for you."
            )
        return (
            "Le vase Atlas est à 320 MAD, la table Tafraout à 1 200 MAD, "
            "le plaid Essaouira à 450 MAD et le set de 6 bols à 280 MAD. "
            "Chaque pièce est faite à la main. Le stock est mis à jour "
            "chaque matin ; je peux confirmer la disponibilité pour vous."
        )
    if lang == "en":
        return (
            "Thank you for your interest in Maison Nour. I would be glad "
            "to help — could you tell me which piece you are interested in?"
        )
    return (
        "Merci de votre intérêt pour Maison Nour. Je serais ravi de vous "
        "renseigner ; pouvez-vous me préciser l'article qui vous intéresse ?"
    )


def build_draft(category: str, sender: str, subject: str, body: str,
                rag_context: list[dict]) -> str:
    """Template draft per category, grounded in the demo KB facts."""
    # Greet by first name, as a shop would: "Bonjour Salma", not the
    # email local part title-cased.
    name = _sender_name(sender).split(" ")[0]
    lang = _lang(body)
    sign = "The Maison Nour team" if lang == "en" else "L'équipe Maison Nour"

    if category == "product_enquiry":
        answer = _product_answer(body, subject, lang)
        if lang == "en":
            return (
                f"Dear {name},\n\nThank you for your email about "
                f"\"{subject}\".\n\n{answer}\n\nPlease let us know if you "
                f"have any other questions.\n\nBest regards,\n{sign}"
            )
        return (
            f"Bonjour {name},\n\nMerci pour votre message au sujet de "
            f"« {subject} ».\n\n{answer}\n\nN'hésitez pas à nous répondre "
            f"si vous avez d'autres questions.\n\nBien cordialement,\n{sign}"
        )

    if category == "customer_complaint":
        t = f"{subject} {body}".lower()
        damaged = _contains(t, ("cassé", "casse", "abîmé", "abime", "broken",
                                "damaged", "défectueux", "défaut"))
        order = _order_number(body)
        if lang == "en":
            action = (
                "Please email a photo to support@maisonnour.ma within 48 "
                "hours. We will arrange a replacement or a refund, whichever "
                "you prefer."
                if damaged else
                (f"We are checking order #{order} with our carrier and will "
                 "update you today." if order else
                 "We are checking this with our carrier and will update you "
                 "today.")
            )
            return (
                f"Dear {name},\n\nWe are sorry to hear about the problem "
                f"with \"{subject}\". We understand your frustration and "
                f"apologise for the inconvenience.\n\n{action}\n\nWe will "
                f"get back to you as soon as possible.\n\nBest regards,\n"
                f"{sign}"
            )
        action = (
            "Merci de nous envoyer une photo à support@maisonnour.ma sous "
            "48 h. Nous vous proposerons un remplacement ou un "
            "remboursement, selon votre préférence."
            if damaged else
            (f"Nous vérifions la commande #{order} auprès de notre "
             "transporteur et nous vous tiendrons informé aujourd'hui."
             if order else
             "Nous vérifions ce point auprès de notre transporteur et nous "
             "vous tiendrons informé aujourd'hui.")
        )
        return (
            f"Bonjour {name},\n\nNous sommes désolés d'apprendre le "
            f"problème que vous avez rencontré au sujet de « {subject} ». "
            f"Nous comprenons votre frustration et nous vous présentons "
            f"nos excuses.\n\n{action}\n\nNous revenons vers vous au plus "
            f"vite.\n\nBien cordialement,\n{sign}"
        )

    if category == "customer_feedback":
        if lang == "en":
            return (
                f"Dear {name},\n\nThank you so much for your feedback about "
                f"\"{subject}\". Suggestions like yours help us improve "
                f"Maison Nour, and we genuinely appreciate it.\n\nWe have "
                f"passed your idea to the team and will keep you posted if "
                f"it ships.\n\nBest regards,\n{sign}"
            )
        return (
            f"Bonjour {name},\n\nMerci beaucoup pour votre retour au sujet "
            f"de « {subject} ». Vos suggestions nous aident à améliorer "
            f"Maison Nour, et nous vous en sommes reconnaissants.\n\nNous "
            f"avons transmis votre idée à l'équipe ; nous vous tiendrons "
            f"informé si elle voit le jour.\n\nBien cordialement,\n{sign}"
        )

    if lang == "en":
        return (
            f"Dear {name},\n\nThank you for your email. Could you share a "
            f"little more detail so we can point you to the right person?"
            f"\n\nBest regards,\n{sign}"
        )
    return (
        f"Bonjour {name},\n\nMerci pour votre message. Pouvez-vous nous "
        f"donner un peu plus de détails afin que nous puissions vous "
        f"orienter vers la bonne personne ?\n\nBien cordialement,\n{sign}"
    )


def proofread(original_body: str, draft: str) -> dict:
    """Mock proofreader: the template drafts are always sendable."""
    if not draft.strip():
        return {
            "send": False,
            "feedback": "Mock proofreader: draft is empty, needs a rewrite.",
            "source": "mock",
        }
    return {
        "send": True,
        "feedback": (
            "Mock proofreader: draft is clear, professional, answers the "
            "customer's request and matches Maison Nour's tone. Ready for "
            "human approval."
        ),
        "source": "mock",
    }


def mock_rag(query: str, k: int = 3) -> list[dict]:
    """Mock RAG: keyword retrieval over the demo KB.

    The source is the real document name (e.g. 'Livraison') so the
    Sources panel shows evidence, not a placeholder. The mock marker
    lives in the run/draft records instead.
    """
    results = kb.retrieve(query, k=k)
    return [{"chunk": r["chunk"], "source": r["source"]} for r in results]


SEED_EMAILS = [
    {
        "thread_id": "thread-livraison-001",
        "sender": "salma.elfassi@example.com",
        "subject": "Délais et frais de livraison à Casablanca",
        "body": (
            "Bonjour,\n\nJe souhaite commander le vase Atlas. Quels sont "
            "les délais de livraison à Casablanca et les frais de port ? "
            "Livrez-vous le samedi ?\n\nMerci,\nSalma"
        ),
        "minutes_ago": 180,
    },
    {
        "thread_id": "thread-france-002",
        "sender": "james.whitfield@example.com",
        "subject": "Do you ship to France?",
        "body": (
            "Hello,\n\nI live in Lyon and would like to order the "
            "Essaouira throw. Do you ship to France, how long does "
            "delivery take, and what are the shipping costs?\n\nThanks,\n"
            "James"
        ),
        "minutes_ago": 150,
    },
    {
        "thread_id": "thread-prix-003",
        "sender": "yasmine.benali@example.com",
        "subject": "Prix de la table Tafraout",
        "body": (
            "Salam,\n\nBghit n3ref combien coûte la table Tafraout et si "
            "elle est toujours disponible. Merci beaucoup.\n\nYasmine"
        ),
        "minutes_ago": 130,
    },
    {
        "thread_id": "thread-casse-004",
        "sender": "julie.dupont@example.com",
        "subject": "Deux bols arrivés cassés",
        "body": (
            "Bonjour,\n\nJ'ai reçu ma commande ce matin et deux bols sont "
            "arrivés cassés. L'emballage était abîmé et j'ai payé pour un "
            "article en bon état. Je souhaite un remplacement ou un "
            "remboursement.\n\nC'est inacceptable, merci de me répondre "
            "rapidement.\nJulie"
        ),
        "minutes_ago": 110,
    },
    {
        "thread_id": "thread-retard-005",
        "sender": "karim.haddad@example.com",
        "subject": "Commande #1042 toujours pas livrée",
        "body": (
            "Bonjour,\n\nMa commande #1042 devait arriver il y a une "
            "semaine et je n'ai toujours rien reçu. Le suivi ne bouge "
            "plus. Pouvez-vous me dire où est mon colis ?\n\nKarim"
        ),
        "minutes_ago": 95,
    },
    {
        "thread_id": "thread-feedback-006",
        "sender": "lena.fischer@example.com",
        "subject": "Suggestion: gift wrapping",
        "body": (
            "Hi,\n\nI love your ceramics — the Atlas vase is beautiful. "
            "It would be great if you offered gift wrapping, especially "
            "for weddings. I would happily pay extra for it.\n\nThanks,\n"
            "Lena"
        ),
        "minutes_ago": 70,
    },
    {
        "thread_id": "thread-feedback-007",
        "sender": "nadia.bennani@example.com",
        "subject": "Bravo pour l'emballage",
        "body": (
            "Bonjour,\n\nJe voulais juste vous féliciter pour l'emballage "
            "de ma dernière commande : tout est arrivé intact et joliment "
            "présenté. Continuez comme ça !\n\nNadia"
        ),
        "minutes_ago": 50,
    },
    {
        "thread_id": "thread-spam-008",
        "sender": "winner@crypto-lottery-xyz.com",
        "subject": "CONGRATULATIONS! You won a crypto prize!",
        "body": (
            "CONGRATULATIONS! You won a crypto lottery prize of 5 Bitcoin! "
            "Click here to claim your reward and double your money with this "
            "exclusive investment opportunity. Act now before it expires!"
        ),
        "minutes_ago": 30,
    },
]


def seed_emails() -> int:
    """Seed the 8 mock inbox emails on first start (idempotent)."""
    with connect() as conn:
        count = conn.execute("SELECT COUNT(*) FROM emails").fetchone()[0]
        if count:
            return 0
        now = datetime.now(timezone.utc)
        for e in SEED_EMAILS:
            received = now - timedelta(minutes=e["minutes_ago"])
            snippet = " ".join(e["body"].split())[:140]
            conn.execute(
                """INSERT INTO emails(thread_id, sender, subject, snippet,
                       body, category, status, received_at, source)
                   VALUES (?, ?, ?, ?, ?, ?, 'new', ?, 'mock')""",
                (
                    e["thread_id"], e["sender"], e["subject"], snippet,
                    e["body"], categorize(e["body"] + " " + e["subject"]),
                    received.isoformat(),
                ),
            )
        return len(SEED_EMAILS)
