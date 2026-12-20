// Photo alignment in metres. The same values drive walnut_scene.py and WebGL.
// Each move is [scale X,Y,Z, offset X,Y,Z] in glTF axes, after the node pose.
window.ROOM_PLAN = {
  "entrance": {"hinge":[3.84,0.5],"angle":72,"width":0.835,"wall":0.49},
  "shoeScale":0.86,
  "poster":{"left":-0.45,"widthScale":1.95,"top":-0.46,"pitch":0.216,"heightScale":2.32},
  "retire":["East entrance lintel","East entrance south jamb","East closet lower return","Trim","Window low bookcase","Window furnishings","R6 | rug short pile fibres","Chair center post","Chair frame","Chair mesh","Chair seat cushion","R6 | full sneaker collection"],
  "move":[
    [["South wall"],[0.736,1,1,0.0015,0,-0.49]],
    [["Closet trim","Closet back wall","East closet upper wall"],[1,1,1.19,0,0,0.609]],
    [["Closet side wall"],[1,1,1,0,0,0.38]],
    [["Closet mirror panel","Runtime | Closet mirror surface"],[1,1,1.20,0,0,-0.516]],
    [["Window","Window blinds","West window south return"],[1,1,0.77,0,0,-0.490]],
    [["Light grey area rug"],[0.934,1,0.811,0.031,0,-0.403]],
    [["Bladeless fan oval","Fan cylindrical base"],[1,1,1,-0.085,0,-0.23]],
    [["Calendar black backing","Calendar lettering"],[0.88,0.91,1,0.294,0.087,0]],
    [["Window wall framed print","Window wall print paper"],[1,0.86,0.81,0,0.167,-0.599]],
    [["Black floor backpack","Black floor backpack.001","Bag details","R6 | Black floor backpack seams and straps","R6 | Black floor backpack.001 seams and straps"],[1,1,1,1.35,2.025,-0.61]],
    [["Sneaker case frame","Sneaker clear doors","Sneaker shelves","Sneaker trophy shelf","Orange sneaker poster backing","Personal shoebox label","Sneaker poster type"],[0.86,1,1,0,0,-0.49]]
  ]
};
