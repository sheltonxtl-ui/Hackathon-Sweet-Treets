"""Build the photo classifier from TinyCLIP. Only needed to change its vocabulary."""
import json
from pathlib import Path
import sys

import numpy as np
import onnx
from onnx import helper, numpy_helper
import onnxruntime as ort
from tokenizers import Tokenizer

# Each name must be an exact library entry. Extra prompts describe what to look for.
treats = {
    "Pepsi": "a bottle or can of pepsi cola",
    "Chocolate chip cookie": "chocolate chip cookies",
    "Strawberry shortcake": "a slice of strawberry shortcake with whipped cream",
    "Skittles": "colorful skittles candies",
    "Vanilla milkshake": "a vanilla milkshake in a tall glass",
    "Pineapple": "a pineapple",
    "Dark chocolate": "pieces of a dark chocolate bar",
    "Ice cream": "an ice cream cone",
    "Macaron": "french macarons, colorful sandwich cookies with filling",
    "Cupcake": "a cupcake with swirled frosting",
    "Donut": "a glazed doughnut",
    "Cake": "a slice of birthday cake with frosting",
    "Brownie": "chocolate brownies",
    "Muffin": "blueberry muffins",
    "Gummy bears": "colorful gummy bear candies",
    "Licorice": "licorice candy twists",
    "Lollipop": "a lollipop on a stick",
    "Chocolate": "milk chocolates",
    "Candy": "wrapped candy",
    "Cola": "a glass of cola with ice",
}
for name in (
    "Oreo|Kit kat|Snickers|Twix|M and ms|Reeses|Starburst|Twizzlers|Sour gummies|"
    "Jelly beans|Marshmallow|Cotton candy|Hard candy|Candy cane|Pop rocks|"
    "Chocolate truffle|White chocolate|Fudge|Caramel popcorn|Pretzel|Baklava|"
    "Churro|Cinnamon roll|Eclair|Cannoli|Cream puff|Cheesecake|Carrot cake|"
    "Tiramisu|Crème brûlée|Flan|Pudding|Chocolate pudding|Mochi|Mooncake|"
    "Waffle|Pancakes|Crepes|Popsicle|Sundae|Banana split|Yogurt|"
    "Milkshake|Chocolate shake|Smoothie|Bubble tea|Lemonade|Coffee|Hot chocolate|"
    "Coca cola|Sprite|Fanta|Watermelon|Banana|Strawberry|Blueberries|Raspberry|"
    "Grapes|Cherries|Peach|Mango|Kiwi|Lemon|Lime|Dragonfruit"
).split("|"):
    treats[name] = name.lower()

# Extra search terms help find relevant articles even when the description
# alone is broad. A term is never returned as a result without a photo match.
search_terms = (
    "Croissant|Pain au chocolat|Canelé|Madeleine (cake)|Brioche|Danish pastry|"
    "Palmier|Mille-feuille|Profiterole|Paris-Brest|Sfogliatella|Beignet|"
    "Apple pie|Cherry pie|Key lime pie|Lemon meringue pie|Pumpkin pie|Pecan pie|"
    "Tart|Egg tart|Pastel de nata|Tarte Tatin|Strudel|Galette|Apple crumble|"
    "Pound cake|Bundt cake|Red velvet cake|Black Forest gateau|Swiss roll|"
    "Fruitcake|Sponge cake|Tres leches cake|Pavlova (cake)|Banana bread|"
    "Rice pudding|Bread pudding|Panna cotta|Mousse|Parfait|Trifle|Custard|"
    "Chocolate cake|Molten chocolate cake|Chocolate bar|Blondie (confection)|"
    "Cookie|Shortbread|Macaroon|Gingerbread|Biscotti|Scone|Stroopwafel|"
    "Gelato|Sorbet|Frozen yogurt|Ice cream sandwich|Soft serve|Banana pudding|"
    "Turkish delight|Halva|Kunafa|Lokma|Nougat|Marzipan|Toffee|Praline|"
    "Caramel apple|Candy apple|Rock candy|Jelly bean|Fruit salad|Candied fruit|"
    "Tanghulu|Tangyuan (food)|Sesame ball|Pineapple bun|Pineapple cake|"
    "Taiyaki|Dorayaki|Dango|Daifuku|Wagashi|Castella|Matcha|Anmitsu|"
    "Mango sticky rice|Halo-halo|Bingsu|Kakigōri|Shaved ice|Ais kacang|"
    "Gulab jamun|Rasgulla|Laddu|Jalebi|Barfi|Ras malai|Kheer|Kulfi|Falooda|"
    "Alfajor|Brigadeiro|Flan (food)|Dulce de leche|Chocotorta|Funnel cake|"
    "Hot chocolate|Frappé coffee|Iced coffee|Cappuccino|Latte|Lassi|"
    "Apple|Pear|Orange (fruit)|Plum|Apricot|Coconut|Lychee|Passion fruit|"
    "Fig|Pomegranate|Blackberry|Durian|Jackfruit|Persimmon|Papaya|Melon"
).split("|")

# Include competing descriptions so an unrelated photo need not win a treat label.
other = [
    "a person", "a face", "a hand", "a pet", "an animal", "a landscape",
    "flowers", "a building", "a car", "a room", "furniture", "a table",
    "a household object", "an electronic device", "a computer keyboard", "a phone",
    "a drawing", "a screenshot", "a book", "text on paper", "clothing",
    "a blurry background", "an empty plate", "a bottle of water", "a coffee mug",
    "savory food", "a meal", "pizza", "a sandwich", "vegetables", "bread",
]

# Score form and appearance independently from the library. Combine the two
# at scan time so even an unnamed dessert can have its own description and mix.
# Each tuple holds a caption for TinyCLIP and the suggested sensory traits.
forms = {
    "pastry": ("golden baked pastries from a bakery", "rich"),
    "sweet bun": ("sweet bread rolls and buns", "rich chewy"),
    "sandwich cookie": ("two cookies with a layer of filling in between", "crunchy"),
    "cake": ("a slice of frosted sponge cake", "rich"),
    "pie": ("a baked dessert pie or tart with a crust and filling", "rich crunchy"),
    "candy": ("pieces of sweet candy", "sweet"),
    "chocolate confection": ("chocolate confections and bonbons", "rich"),
    "dessert balls": ("round balls of sweet dessert served on a plate", "rich"),
    "jelly dessert": ("translucent gelatin jelly desserts", "chewy"),
    "frozen dessert": ("shaved ice or ice cream dessert", "creamy"),
    "dessert cup": ("a layered sweet dessert in a glass or cup", "creamy"),
    "pudding": ("a bowl of sweet custard dessert", "creamy rich"),
    "fruit": ("fresh colorful fruit", "tart"),
    "sweet drink": ("a sweet cold drink in a cup with a straw", "sweet"),
    "sweet snack": ("a packet of sweets in a colorful wrapper", "sweet"),
    "fruit skewer": ("colorful candied fruits on skewers at a street market", "tart crunchy"),
    "dessert bowl": ("a bowl of mixed fruit and sweet toppings served with a scoop of ice cream", "creamy"),
    "rice dessert": ("sticky rice sweets and soft rice cakes", "chewy"),
    "sweet fritter": ("a golden fried sweet dough dessert", "rich crunchy"),
    "dessert roll": ("a spiral roll of sweet dough with filling", "rich"),
}
details = {
    "flaky": ("flaky layers of crispy buttery pastry", "rich crunchy"),
    "powdered": ("a dessert dusted with white powdered sugar", "sweet"),
    "glazed": ("a shiny sugar glazed dessert covered in syrup", "sweet"),
    "cream-filled": ("a dessert filled with a thick layer of cream", "creamy"),
    "frosted": ("a dessert topped with swirls of fluffy frosting", "creamy rich"),
    "fruit-topped": ("a dessert topped with fresh berries and sliced fruits", "tart"),
    "chocolate-coated": ("a dessert covered in dark chocolate", "bitter rich"),
    "crunchy": ("a dessert with crunchy crumbs and chopped nuts", "crunchy"),
    "layered": ("a dessert with many distinct layers", "rich"),
    "chewy": ("colorful chewy gummy sweets", "chewy"),
    "colorful": ("a bright multicolored rainbow dessert", "sweet"),
    "caramelized": ("a dessert with a browned caramelized crust", "crunchy rich"),
    "striped": ("striped sweets with alternating bands of color", "sweet"),
    "sugar-coated": ("a treat coated in sparkling sugar crystals", "crunchy"),
}
source = Path(sys.argv[1])
target = Path(__file__).resolve().parents[1] / "assets" / "vision"
model = onnx.load(source / "model.onnx")
encoder = onnx.utils.Extractor(model).extract_model(["input_ids", "attention_mask"], ["text_embeds"])
session = ort.InferenceSession(encoder.SerializeToString(), providers=["CPUExecutionProvider"])
tokenizer = Tokenizer.from_file(str(source / "tokenizer.json")).compile()


def embed(name, description):
    prompts = [f"a photo of {name.lower()}.", f"a close-up photo of {description}.", description]
    ids = [tokenizer.encode(prompt).ids for prompt in prompts]
    tokens = np.zeros((len(ids), max(map(len, ids))), dtype=np.int64)
    mask = np.zeros_like(tokens)
    for row, seq in enumerate(ids):
        tokens[row, :len(seq)] = seq
        mask[row, :len(seq)] = 1
    vectors, = session.run(None, {"input_ids": tokens, "attention_mask": mask})
    mean = vectors.mean(axis=0)
    return mean / np.linalg.norm(mean)


# Bake the text vectors into the image graph. The browser needs no tokenizer or text model.
vectors = [embed(name, desc) for name, desc in treats.items()] + [embed(desc, desc) for desc in other]
vision = onnx.utils.Extractor(model).extract_model(["pixel_values"], ["image_embeds"])
graph = vision.graph
# The WebAssembly ConvInteger kernel expects unsigned weights. Move the zero
# point by the same amount to preserve every dequantized weight.
for tensor in graph.initializer:
    if "patch_embedding.weight" in tensor.name and tensor.data_type == onnx.TensorProto.INT8:
        unsigned = (numpy_helper.to_array(tensor).astype(np.int16) + 128).astype(np.uint8)
        tensor.CopyFrom(numpy_helper.from_array(unsigned, tensor.name))
graph.initializer.append(numpy_helper.from_array(np.stack(vectors, axis=1), "library"))
graph.node.append(helper.make_node("MatMul", ["image_embeds", "library"], ["scores"]))
# Keep the normalized image vector for comparing the scan to online photos.
graph.output.append(helper.make_tensor_value_info("scores", onnx.TensorProto.FLOAT, [1, len(vectors)]))
terms = [embed(term, term.lower()) for term in search_terms]
graph.initializer.append(numpy_helper.from_array(np.stack(terms, axis=1), "terms"))
graph.node.append(helper.make_node("MatMul", ["image_embeds", "terms"], ["hints"]))
graph.output.append(helper.make_tensor_value_info("hints", onnx.TensorProto.FLOAT, [1, len(terms)]))
features = []
feature_vectors = []
for group, descriptions in [("form", forms), ("detail", details)]:
    for label, (caption, traits) in descriptions.items():
        features.append({"group": group, "label": label, "traits": traits.split()})
        feature_vectors.append(embed(label, caption))
graph.initializer.append(numpy_helper.from_array(np.stack(feature_vectors, axis=1), "features"))
graph.node.append(helper.make_node("MatMul", ["image_embeds", "features"], ["clues"]))
graph.output.append(helper.make_tensor_value_info("clues", onnx.TensorProto.FLOAT, [1, len(features)]))
onnx.checker.check_model(vision)
onnx.save(vision, target / "treats.onnx")
(target / "names.json").write_text(json.dumps(list(treats), indent=2) + "\n")
(target / "features.json").write_text(json.dumps(features, indent=2) + "\n")
(target / "search-terms.json").write_text(json.dumps(search_terms, indent=2) + "\n")
