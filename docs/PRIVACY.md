# Privacy

- **Ownership**: the candidate owns identity and contact data; sharing is opt-in, specific and revocable. See CONSENT_MODEL.md.
- **No silent sharing**: registering, paying, connecting GitHub, completing a course, earning a score, saving or opening jobs, and applying do not disclose identity. Applications show employers a pseudonymous ID, demonstrated skills and (only if enabled) the score.
- **Scores**: hidden unless the candidate enables score sharing; can be hidden again, disputed (`score_disputes`) and re-assessed. Not a certification or guarantee.
- **GitHub**: public data by default; private repositories need separate authorization; employers see only evidence the candidate opted in, never repository contents.
- **Access transparency**: candidates can list every employer access, allowed or denied.
- **Admins**: administrative reads of personal data are audit-logged; the consent audit and privacy metrics show candidates by pseudonym only.
- **Retention/deletion (current state)**: GitHub disconnect deletes derived data by default; subscription records expire. A general data-export/deletion workflow is **not** implemented (table `candidate_data_exports` records requests); define retention periods with counsel before launch (India DPDP Act and any EU/UK users under GDPR). The consent text and policy version should be reviewed by a lawyer.
- **Language**: interface labels are translated; employer job descriptions are never altered.
