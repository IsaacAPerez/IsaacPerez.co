// Photo alignment in metres. The same values drive walnut_scene.py and WebGL.
// Moves are [scale X,Y,Z, offset X,Y,Z, optional yaw in degrees] in glTF axes.
// After the node pose, scale, rotate about Y and then offset. The two bags
// lie flat across the right shelf. Their shared buckle mesh turns with them.
// Recess the passage walls and soffit inside the bathroom jamb. The lintel
// meets the two walls and the tub rim sits behind the trolley's rear wheels.
window.ROOM_PLAN = {
  "entrance": {"hinge":[3.84,0.5],"angle":68,"width":0.835,"wall":0.49},
  "shoeScale":0.86,
  "poster":{"left":-0.45,"widthScale":1.95,"top":-0.46,"pitch":0.216,"heightScale":2.32},
  "retire":["East entrance lintel","East entrance south jamb","East closet lower return","Trim","Window low bookcase","Window furnishings","R6 | rug short pile fibres","Chair center post","Chair frame","Chair mesh","Chair seat cushion","R6 | full sneaker collection"],
  "move":[
    [["Bathroom passage north wall"],[0.966666667,1,1,0.131666667,0,-0.001]],
    [["Passage lowered soffit"],[0.956043956,1,1,0.173626374,0,0]],
    [["East passage return"],[1.166666667,1,1,-0.666666667,0,0]],
    [["Bathroom door lintel"],[1,1,1,0,0,0.01]],
    [["Bathtub"],[1,1,1,0,0,0.05]],
    [["South wall"],[0.736,1,1,0.0015,0,-0.49]],
    [["Closet trim","Closet back wall","East closet upper wall"],[1,1,1.19,0,0,0.609]],
    [["Closet side wall"],[1,1,1,0,0,0.38]],
    [["Closet mirror panel","Runtime | Closet mirror surface"],[1,1,1.20,0,0,-0.516]],
    [["Closet interior chest","Closet fittings","Closet clothes","R4 | closet shaped hangers"],[0.78,1,1,0.93,0,0]],
    [["Window","Window blinds","West window south return"],[1,1,0.77,0,0,-0.490]],
    [["Light grey area rug"],[0.934,1,0.811,0.031,0,-0.403]],
    [["Bladeless fan oval","Fan cylindrical base"],[1,1,1,-0.085,0,-0.23]],
    [["Calendar black backing","Calendar lettering"],[0.88,0.91,1,0.294,0.087,0]],
    [["Window wall framed print","Window wall print paper"],[1,0.86,0.81,0,0.167,-0.599]],
    [["Black floor backpack","Black floor backpack.001","Bag details","R6 | Black floor backpack seams and straps","R6 | Black floor backpack.001 seams and straps"],[0.75,0.52,0.75,3.711,2.0456,-3.8,-90]],
    [["Sneaker case frame","Sneaker clear doors","Sneaker shelves","Sneaker trophy shelf","Orange sneaker poster backing","Personal shoebox label","Sneaker poster type"],[0.86,1,1,0,0,-0.49]]
  ]
};
