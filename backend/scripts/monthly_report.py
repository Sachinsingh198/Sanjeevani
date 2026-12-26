"""Render a closed UTC month. Only aggregate counts leave the service."""
from io import BytesIO
from pathlib import Path
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen.canvas import Canvas


def render(report):
    out = BytesIO()
    doc = Canvas(out, pagesize=A4)
    doc.setTitle("Sanjeevani monthly activity " + report["period"])
    doc.setFillColorRGB(.06,.26,.24)
    doc.roundRect(35,715,525,92,14,fill=1,stroke=0)
    doc.setFillColorRGB(1,1,1)
    doc.setFont("Helvetica-Bold",20)
    doc.drawString(54,768,"Sanjeevani   /   District activity")
    doc.setFont("Helvetica",12)
    doc.drawString(54,738,report["period"]+"   UTC   |   Aggregate records")
    lab = ["Field visits", "Chat records", "Red tier"]
    for i,k in enumerate(["field","chat","total_red_cases"]):
        doc.setFillColorRGB(.08,.34,.28)
        doc.setFont("Helvetica-Bold",20)
        doc.drawString(50+175*i,676,str(report[k]))
        doc.setFont("Helvetica",10)
        doc.drawString(50+175*i,659,lab[i])
    for i,row in enumerate([dict(date="Day",field="Field",chat="Chat",red="Red",total_cases="Total")]+report["daily_timeline"]):
        y=626-17*i
        if i%2==0:
            doc.setFillColorRGB(.89,.95,.93)
            doc.rect(40,y-4,515,17,fill=1,stroke=0)
        doc.setFillColorRGB(.06,.21,.21)
        doc.setFont("Helvetica" if i else "Helvetica-Bold",10)
        for j,k in enumerate(["date","field","chat","red","total_cases"]):
            doc.drawString(52+j*110,y,str(row[k]))
    doc.drawString(50,54,"Counts represent encounters. One person may have multiple records.")
    doc.save()
    return out.getvalue()


if __name__ == "__main__":
    import sys
    from app.api.admin_api import monthly_report
    result = monthly_report()
    folder = Path(sys.argv[1])
    folder.mkdir(parents=True,exist_ok=True,mode=0o700)
    from app.api.coordination import workbook
    for suffix, build in ((".pdf", render), (".xlsx", workbook)):
        path = folder / (result["period"] + suffix)
        temporary = path.with_suffix(suffix + ".tmp")
        temporary.write_bytes(build(result))
        temporary.replace(path)
