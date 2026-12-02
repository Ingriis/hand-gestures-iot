from pathlib import Path
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output" / "pdf" / "Informe-Practica-5.1.pdf"
OUT.parent.mkdir(parents=True, exist_ok=True)
NAVY, TEAL = colors.HexColor("#101b2e"), colors.HexColor("#087f83")
PALE, GREEN, AMBER = colors.HexColor("#edf4f8"), colors.HexColor("#e5f5ec"), colors.HexColor("#fff1d8")
INK, MUTED = colors.HexColor("#1b2738"), colors.HexColor("#52647a")
S = getSampleStyleSheet()
S.add(ParagraphStyle(name="TitleX", parent=S["Title"], fontName="Helvetica-Bold", fontSize=23, leading=27, textColor=NAVY, alignment=0, spaceAfter=4*mm))
S.add(ParagraphStyle(name="SectionX", parent=S["Heading2"], fontName="Helvetica-Bold", fontSize=14, leading=17, textColor=TEAL, spaceBefore=3*mm, spaceAfter=2*mm))
S.add(ParagraphStyle(name="SubX", parent=S["Heading3"], fontName="Helvetica-Bold", fontSize=10, leading=12, textColor=NAVY, spaceBefore=2*mm, spaceAfter=1*mm))
S.add(ParagraphStyle(name="BodyX", parent=S["BodyText"], fontName="Helvetica", fontSize=8.5, leading=11.5, textColor=INK, spaceAfter=1.5*mm))
S.add(ParagraphStyle(name="CellX", parent=S["BodyText"], fontName="Helvetica", fontSize=7.2, leading=9, textColor=INK))
S.add(ParagraphStyle(name="HeadX", parent=S["BodyText"], fontName="Helvetica-Bold", fontSize=7.2, leading=9, textColor=colors.white))
S.add(ParagraphStyle(name="MutedX", parent=S["BodyText"], fontName="Helvetica", fontSize=7.3, leading=9.5, textColor=MUTED))

def para(text, style="BodyX"):
    return Paragraph(text, S[style])

def table(rows, widths, colors_rows=True):
    t = Table(rows, colWidths=widths, repeatRows=1, hAlign="LEFT")
    commands = [("VALIGN", (0,0), (-1,-1), "TOP"), ("GRID", (0,0), (-1,-1), .35, colors.HexColor("#c7d4df")),
                ("LEFTPADDING", (0,0), (-1,-1), 5), ("RIGHTPADDING", (0,0), (-1,-1), 5),
                ("TOPPADDING", (0,0), (-1,-1), 4), ("BOTTOMPADDING", (0,0), (-1,-1), 4),
                ("BACKGROUND", (0,0), (-1,0), NAVY)]
    if colors_rows:
        commands.append(("ROWBACKGROUNDS", (0,1), (-1,-1), [colors.white, PALE]))
    t.setStyle(TableStyle(commands))
    return t

def page(canvas, doc):
    w, h = landscape(A4)
    canvas.saveState()
    canvas.setFillColor(NAVY); canvas.rect(0, h-7*mm, w, 7*mm, fill=1, stroke=0)
    canvas.setStrokeColor(colors.HexColor("#ccd8e2")); canvas.line(18*mm, 13*mm, w-18*mm, 13*mm)
    canvas.setFont("Helvetica", 7.5); canvas.setFillColor(MUTED)
    canvas.drawString(18*mm, 8*mm, "Practica 5.1 | Vision por computadora para IoT")
    canvas.drawRightString(w-18*mm, 8*mm, f"Pagina {doc.page}")
    canvas.restoreState()

doc = SimpleDocTemplate(str(OUT), pagesize=landscape(A4), leftMargin=18*mm, rightMargin=18*mm,
                        topMargin=15*mm, bottomMargin=18*mm, title="Practica 5.1 - Vision por computadora para IoT")
story = [
    para("INFORME DE IMPLEMENTACION Y VALIDACION", "MutedX"),
    para("Vision por computadora para IoT", "TitleX"),
    para("Reconocimiento de gestos de ambas manos para controlar una carretilla elevadora IoT", "SectionX"),
]
meta = [
    [para("Institucion", "HeadX"), para("________________________________________", "CellX"), para("Grupo", "HeadX"), para("________________________", "CellX")],
    [para("Estudiante", "HeadX"), para("________________________________________", "CellX"), para("Fecha", "HeadX"), para("30 de noviembre de 2026", "CellX")],
    [para("Repositorio", "HeadX"), para("github.com/Ingriis/hand-gestures-iot", "CellX"), para("Aplicacion", "HeadX"), para("ingriis.github.io/hand-gestures-iot/", "CellX")],
]
mt = Table(meta, colWidths=[25*mm, 91*mm, 22*mm, 96*mm])
mt.setStyle(TableStyle([("BACKGROUND",(0,0),(0,-1),NAVY),("BACKGROUND",(2,0),(2,-1),NAVY),("BACKGROUND",(1,0),(1,-1),PALE),("BACKGROUND",(3,0),(3,-1),PALE),("GRID",(0,0),(-1,-1),.4,colors.HexColor("#c7d4df")),("VALIGN",(0,0),(-1,-1),"MIDDLE"),("LEFTPADDING",(0,0),(-1,-1),6),("TOPPADDING",(0,0),(-1,-1),6),("BOTTOMPADDING",(0,0),(-1,-1),6)]))
story += [mt, Spacer(1,3*mm), para("Objetivo", "SubX"),
          para("Implementar una interfaz web que detecta hasta dos manos con MediaPipe, representa sus 21 landmarks y transforma posturas estables en comandos del vehiculo. El video se procesa en el navegador y solo se envia el movimiento al endpoint acordado."),
          Spacer(1,2*mm)]
safe = Table([[para("Alcance REST: POST /vehicles/1/movements. La unidad fisica estuvo desconectada durante las comprobaciones reales. Ningun resultado acredita movimiento fisico.", "BodyX")]], colWidths=[234*mm])
safe.setStyle(TableStyle([("BACKGROUND",(0,0),(-1,-1),GREEN),("BOX",(0,0),(-1,-1),.7,TEAL),("LEFTPADDING",(0,0),(-1,-1),8),("TOPPADDING",(0,0),(-1,-1),7),("BOTTOMPADDING",(0,0),(-1,-1),7)]))
story += [safe, para("Diseno e implementacion", "SectionX"),
          para("La interfaz estilo centro de mando se adapta al viewport y bloquea el scroll de pagina. WSS se conecta automaticamente en modo escucha. REST inicia desarmado y requiere calibracion, WSS abierto y estado inicial conectado=false. La perdida o ambiguedad sostenida provoca parada y desarme; DETENER + CERRAR agrupa la parada local y el cierre de camara."),
          para("Mapa de gestos", "SubX")]
gestures = [[para("Mano / postura", "HeadX"), para("Accion", "HeadX"), para("ID", "HeadX")]]
for row in [("Izquierda: pulgar arriba", "AVANZAR", "1"), ("Izquierda: pulgar abajo", "RETROCEDER", "2"),
            ("Izquierda arriba + derecha indice", "AVANZAR_IZQUIERDA", "13"), ("Izquierda arriba + derecha indice y medio", "AVANZAR_DERECHA", "14"),
            ("Izquierda abajo + derecha indice", "RETROCEDER_IZQUIERDA", "15"), ("Izquierda abajo + derecha indice y medio", "RETROCEDER_DERECHA", "16"),
            ("Derecha indice / indice+medio / pulgar arriba", "Subir / bajar horquillas / luces", "5 / 6 / 8"), ("Palma abierta, ambos punos o boton", "DETENER prioritario", "9")]:
    gestures.append([para(x,"CellX") for x in row])
story += [table(gestures, [92*mm, 130*mm, 25*mm]), PageBreak(),
          para("Pruebas de contrato REST y WSS", "TitleX"),
          para("Sesion real del 1 de diciembre de 2026 UTC, con confirmacion de unidad desconectada. initial_state del vehiculo 1 reporto conectado=0. Las solicitudes aceptadas respondieron HTTP 201 y generaron evento movement, origin=MANUAL. Horarios UTC.")]
contracts = [[para("POST command_id", "HeadX"), para("HTTP", "HeadX"), para("Evento WSS: id_comando / codigo / comando", "HeadX"), para("Hora UTC", "HeadX"), para("Resultado", "HeadX")]]
data = [("1 - Avanzar","201","1 / 1 / AVANZAR","05:29:31.357966","Aprobado"), ("2 - Retroceder recto","409 (previo)","Sin evento (prueba previa)","-","Pendiente: usuaria confirma activacion"),
        ("13 - Avanzar + izquierda","201","13 / 14 / AVANZAR_IZQUIERDA","05:29:32.062148","Aprobado"), ("14 - Avanzar + derecha","201","14 / 15 / AVANZAR_DERECHA","05:29:32.202290","Aprobado"),
        ("15 - Retroceder + izquierda","201","15 / 16 / RETROCEDER_IZQUIERDA","05:29:32.342960","Aprobado"), ("16 - Retroceder + derecha","201","16 / 17 / RETROCEDER_DERECHA","05:29:32.440987","Aprobado"),
        ("5 - Subir horquillas","201","5 / 5 / SUBIR_HORQUILLAS","05:29:32.571920","Aprobado"), ("6 - Bajar horquillas","201","6 / 6 / BAJAR_HORQUILLAS","05:29:32.741002","Aprobado"),
        ("8 - Luces","201","8 / 8 / LUCES","05:29:32.891922","Aprobado"), ("9 - DETENER","201","9 / 9 / DETENER","05:29:33.059011","Aprobado")]
contracts += [[para(x,"CellX") for x in row] for row in data]
ct = table(contracts, [45*mm, 14*mm, 96*mm, 34*mm, 58*mm])
ct.setStyle(TableStyle([("BACKGROUND",(0,1),(-1,1),GREEN),("BACKGROUND",(0,2),(-1,2),AMBER),("BACKGROUND",(0,3),(-1,-1),GREEN)]))
story += [ct, para("Hallazgos", "SubX"),
          para("En una comprobacion anterior, el #2 fue rechazado con HTTP 409. La usuaria informa que el comando ya fue activado; por eso vuelve a estar habilitado en la aplicacion y queda pendiente de una nueva comprobacion REST/WSS. El backend publica en diagonales codigo = command_id + 1 (ejemplo: POST 13 produce codigo 14); #15 y #16 si fueron aceptados en la prueba previa."),
          para("Prueba independiente STOP: HTTP 201; evento id_comando=9, codigo=9, DETENER, origin=MANUAL, 2026-12-01T05:25:48.264144+00:00. El estado posterior mantuvo DETENER y conectado=0. HTTP 201 y WSS acreditan aceptacion/publicacion del backend, no accion fisica.", "BodyX"), PageBreak(),
          para("Validacion y conclusiones", "TitleX"), para("Calidad automatizada", "SectionX"),
          para("20 pruebas aprobadas, 0 fallidas (Node.js 24.13.1). Cubren gestos sinteticos, diagonales, STOP prioritario, perdida de seguimiento, arbitraje, REST simulado, errores HTTP y filtrado WSS." )]
quality = [[para("Verificacion","HeadX"),para("Resultado","HeadX"),para("Alcance","HeadX")],
           [para("Pruebas automatizadas","CellX"),para("20 aprobadas","CellX"),para("Datos sintéticos y REST/WSS simulado","CellX")],
           [para("Contratos REST/WSS reales","CellX"),para("9 aceptados; #2 pendiente de repetir","CellX"),para("#2 dio 409 antes de activacion; conectado=0 en prueba previa","CellX")],
           [para("GitHub Pages","CellX"),para("HTTP 200 verificado en revision anterior","CellX"),para("Revalidar despues de publicar esta revision","CellX")],
           [para("Camara, manos y landmarks reales","CellX"),para("Pendiente de prueba manual","CellX"),para("Captura necesaria: 2/2 manos y 21 puntos por mano","CellX")],
           [para("Vista movil, permisos y teclado","CellX"),para("Pendiente de inspeccion","CellX"),para("Anexar capturas/resultados","CellX")],
           [para("CORS desde GitHub Pages","CellX"),para("Pendiente","CellX"),para("Probar desde HTTPS con unidad desconectada","CellX")]]
story += [table(quality,[53*mm,62*mm,133*mm]), para("Conclusiones", "SectionX"),
          para("Se implemento deteccion local y se validaron los contratos permitidos REST/WSS. Al volver a neutral, la aplicacion envia STOP y mantiene el control armado; tambien lo conserva al cambiar de comando. La perdida de seguimiento, la ambiguedad, el STOP explicito, los errores y la desconexion WSS todavia desarman por seguridad. Tras una respuesta HTTP 409 anterior, la usuaria confirma que el retroceso recto esta activo y la interfaz vuelve a permitirlo; la revalidacion real sigue pendiente."),
          para("Evidencias por agregar", "SubX")]
evidence=[[para("Evidencia","HeadX"),para("Archivo / resultado","HeadX"),para("Estado","HeadX")]]
for label in ["Camara: ambas manos y 21 landmarks por mano","Gestos basicos y mecanismos detectados","Pantalla movil sin scroll y controles visibles","Permiso de camara, teclado y foco"]:
    evidence.append([para(label,"CellX"),para("____________________________________________","CellX"),para("Pendiente","CellX")])
story += [table(evidence,[100*mm,118*mm,30*mm]), Spacer(1,3*mm),
          para("Firma estudiante: ____________________________________     Revision docente: ____________________________________", "BodyX"),
          para("Referencias: github.com/Ingriis/hand-gestures-iot | https://ingriis.github.io/hand-gestures-iot/ | POST /vehicles/1/movements | WSS /ws/vehicles/1", "MutedX")]
doc.build(story, onFirstPage=page, onLaterPages=page)
print(OUT)
