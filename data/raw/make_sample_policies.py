"""Creates three FICTIONAL policy PDFs next to this script."""
from pathlib import Path
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate

POLICIES = [
 ("HR-104", "Leave Policy", "Human Resources", [
  [("Annual leave", "Full-time employees receive 18 days of paid annual leave per calendar year, accrued at 1.5 days per month. Up to 6 unused days carry over to the next year."),
   ("Applying", "Submit annual leave requests in the HR portal at least 10 working days in advance.")],
  [("Sick leave", "Employees receive 12 days of paid sick leave per calendar year. A medical certificate is required for absences longer than 2 consecutive working days. Unused sick leave does not carry over.")]]),
 ("WFH-02", "Remote Work and Equipment Policy", "Operations", [
  [("Eligibility", "Employees who have completed probation may work remotely up to 3 days per week with manager approval.")],
  [("Equipment reimbursement", "The company reimburses work-from-home equipment up to USD 500 per employee every 24 months. Eligible items are monitors, chairs, desks, keyboards and headsets. Claims need receipts and must be filed within 30 days of purchase.")]]),
 ("SEC-07", "Security Incident Response Policy", "Information Security", [
  [("Reporting", "Report any suspected security incident within 1 hour of discovery by emailing security@example.com or calling the internal security hotline, extension 7777. Include what happened, when, and which systems are affected.")],
  [("Containment", "Disconnect an affected device from the network but do not power it off or delete files. The security team acknowledges reports within 30 minutes.")]]),
]

styles = getSampleStyleSheet()
for code, title, dept, pages in POLICIES:
    story = []
    for number, sections in enumerate(pages):
        if number:
            story.append(PageBreak())
        story.append(Paragraph(f"{code} {title} (fictional sample)", styles["Title"]))
        for heading, body in sections:
            story += [Paragraph(heading, styles["Heading2"]), Paragraph(body, styles["BodyText"])]
    out = Path(__file__).parent / f"{code}.pdf"
    SimpleDocTemplate(str(out), pagesize=A4, title=title, subject=dept).build(story)
    print("wrote", out.name)
