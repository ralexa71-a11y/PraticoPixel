"""PraticoPixel Transfer Studio desktop interface."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import tkinter as tk
from tkinter import filedialog, messagebox, ttk

from PIL import Image, ImageTk

from transfer import load_image, match_style, save_png

TITLE = "PraticoPixel Transfer Studio"
IMAGE_TYPES = [("Immagini", "*.png *.jpg *.jpeg *.webp *.bmp *.tif *.tiff"),
               ("Tutti i file", "*")]
PREVIEW_SIZE = (480, 360)
BACKGROUND = "#131821"
PANEL = "#202835"
TEXT = "#eef3fa"
MUTED = "#aebacb"
ACCENT = "#b9edaa"


def thumbnail(image):
    preview = image.copy()
    preview.thumbnail(PREVIEW_SIZE, Image.Resampling.LANCZOS)
    if not preview.getchannel("A").getbbox():
        # A tiny visible feature may disappear when the whole image is reduced.
        preview = image.crop(image.getchannel("A").getbbox())
        preview.thumbnail(PREVIEW_SIZE, Image.Resampling.LANCZOS)
    return preview


def export_image(source, reference, strength, destination):
    save_png(match_style(source, reference, strength), destination)


class Studio:
    def __init__(self, root):
        self.root = root
        self.images = {}
        self.previews = {}
        self.paths = {}
        self.cards = {}
        self.preview_job = None
        self.export_job = None
        self.worker = ThreadPoolExecutor(max_workers=1)
        self.strength = tk.DoubleVar(value=75)
        self.percent = tk.StringVar(value="75%")
        self.status = tk.StringVar(value="Apri una foto di partenza e un riferimento.")

        root.title(TITLE)
        root.geometry("1220x645")
        root.minsize(830, 500)
        root.configure(background=BACKGROUND)
        root.protocol("WM_DELETE_WINDOW", self.close)
        root.bind("<Control-o>", lambda _: self.open_image("source"))
        root.bind("<Control-s>", lambda _: self.export())
        self.build()

    def build(self):
        frame = tk.Frame(self.root, background=BACKGROUND, padx=26, pady=22)
        frame.pack(fill="both", expand=True)
        tk.Label(frame, text=TITLE, bg=BACKGROUND, fg=TEXT,
                 font=("Segoe UI", 24, "bold"), anchor="w").pack(fill="x")
        tk.Label(frame, text="Trasferisci palette e contrasto da una foto di riferimento.",
                 bg=BACKGROUND, fg=MUTED, font=("Segoe UI", 11),
                 anchor="w").pack(fill="x", pady=(2, 20))

        workspace = tk.Frame(frame, background=BACKGROUND)
        workspace.pack(fill="both", expand=True)
        workspace.rowconfigure(0, weight=1)
        for column, key, title, action in (
            (0, "source", "Foto di partenza", "Apri foto"),
            (1, "reference", "Riferimento", "Apri riferimento"),
            (2, "result", "Risultato", None),
        ):
            workspace.columnconfigure(column, weight=1, uniform="cards")
            card = tk.Frame(workspace, background=PANEL, padx=12, pady=12)
            card.grid(row=0, column=column, sticky="nsew", padx=5)
            tk.Label(card, text=title, bg=PANEL, fg=TEXT,
                     font=("Segoe UI", 12, "bold"), anchor="w").pack(fill="x")
            placeholder = "Apri un’immagine" if action else "In attesa delle due immagini"
            canvas = tk.Canvas(card, bg=BACKGROUND, highlightthickness=0, width=1, height=1)
            canvas.pack(fill="both", expand=True, pady=10)
            canvas.bind("<Configure>", lambda _, name=key: self.draw(name))
            info = tk.StringVar(value=placeholder)
            tk.Label(card, textvariable=info, bg=PANEL, fg=MUTED, anchor="w",
                     font=("Segoe UI", 9)).pack(fill="x")
            button = ttk.Button(card, text=action or "Esporta PNG",
                                command=(lambda name=key: self.open_image(name))
                                if action else self.export)
            button.pack(anchor="w", pady=(9, 0))
            if not action:
                self.export_button = button
                button.state(["disabled"])
            self.cards[key] = (canvas, info)

        controls = tk.Frame(frame, bg=BACKGROUND)
        controls.pack(fill="x", pady=(16, 5))
        tk.Label(controls, text="Intensità", bg=BACKGROUND, fg=TEXT,
                 font=("Segoe UI", 10, "bold")).pack(side="left")
        ttk.Scale(controls, from_=0, to=100, variable=self.strength, length=220,
                  command=self.change_strength).pack(side="left", padx=12)
        tk.Label(controls, textvariable=self.percent, bg=BACKGROUND, fg=ACCENT,
                 width=5, anchor="w").pack(side="left")
        tk.Label(frame, textvariable=self.status, bg=BACKGROUND, fg=MUTED,
                 anchor="w").pack(fill="x")

    def draw(self, key):
        canvas, _ = self.cards[key]
        canvas.delete("all")
        image = self.previews.get(key)
        width, height = canvas.winfo_width(), canvas.winfo_height()
        if image is None:
            canvas.create_text(width // 2, height // 2, text="Nessuna anteprima", fill=MUTED)
            return
        fitted = image.copy()
        fitted.thumbnail((max(1, width - 12), max(1, height - 12)), Image.Resampling.LANCZOS)
        canvas.photo = ImageTk.PhotoImage(fitted)
        canvas.create_image(width // 2, height // 2, image=canvas.photo)

    def open_image(self, key):
        filename = filedialog.askopenfilename(parent=self.root, filetypes=IMAGE_TYPES)
        if not filename:
            return
        path = Path(filename)
        try:
            image = load_image(path)
            if not image.getchannel("A").getbbox():
                raise ValueError("L’immagine è completamente trasparente.")
        except (OSError, ValueError, Image.DecompressionBombError) as error:
            messagebox.showerror(TITLE, f"Impossibile aprire l’immagine.\n{error}", parent=self.root)
            return
        self.images[key] = image
        self.paths[key] = path
        self.previews[key] = thumbnail(image)
        self.cards[key][1].set(f"{path.name[:32]}  ·  {image.width} × {image.height}")
        self.draw(key)
        if self.preview_job is not None:
            self.root.after_cancel(self.preview_job)
        self.refresh()

    def change_strength(self, _):
        self.percent.set(f"{round(self.strength.get())}%")
        if self.preview_job is not None:
            self.root.after_cancel(self.preview_job)
        self.preview_job = self.root.after(70, self.refresh)

    def refresh(self):
        self.preview_job = None
        if len(self.images) != 2:
            return
        self.previews["result"] = match_style(
            self.previews["source"], self.previews["reference"], self.strength.get() / 100
        )
        self.draw("result")
        source = self.images["source"]
        self.cards["result"][1].set(f"PNG  ·  {source.width} × {source.height}")
        if self.export_job is None:
            self.export_button.state(["!disabled"])
            self.status.set("Il PNG conserva le dimensioni e la trasparenza della foto di partenza.")

    def export(self):
        if len(self.images) != 2 or self.export_job is not None:
            return
        filename = filedialog.asksaveasfilename(
            parent=self.root, defaultextension=".png", filetypes=[("Immagine PNG", "*.png")],
            initialfile=f"{self.paths['source'].stem}-stile.png",
        )
        if not filename:
            return
        destination = Path(filename)
        if destination.suffix.lower() != ".png":
            messagebox.showerror(TITLE, "Scegli un nome con estensione .png.", parent=self.root)
            return
        if any(destination.resolve() == path.resolve() for path in self.paths.values()):
            messagebox.showerror(TITLE, "Scegli un nome diverso dalle immagini aperte.", parent=self.root)
            return
        self.export_button.state(["disabled"])
        self.status.set("Esportazione in corso…")
        self.export_job = self.worker.submit(
            export_image, self.images["source"], self.images["reference"],
            self.strength.get() / 100, destination,
        )
        self.root.after(100, self.check_export, destination)

    def check_export(self, destination):
        if not self.export_job.done():
            self.root.after(100, self.check_export, destination)
            return
        try:
            self.export_job.result()
        except (OSError, ValueError) as error:
            self.status.set("Esportazione non riuscita.")
            messagebox.showerror(TITLE, str(error), parent=self.root)
        else:
            self.status.set(f"Esportato: {destination.name}")
        finally:
            self.export_job = None
            self.export_button.state(["!disabled"])

    def close(self):
        if self.export_job is not None:
            self.status.set("Attendi il completamento dell’esportazione prima di chiudere.")
            return
        self.worker.shutdown(wait=False)
        self.root.destroy()


if __name__ == "__main__":
    root = tk.Tk()
    Studio(root)
    root.mainloop()
