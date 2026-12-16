# Astra Earth road packs

The database in [astra-earth-data.js](../astra-earth-data.js) is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The module contains all six derived packs in machine-readable form. No private ride data was used.

## Sources and processing

* Road geometry and sampled heights came from [BRouter routing segments](https://brouter.de/brouter/segments4/) on 16 December 2026. We routed public waypoints locally with BRouter 1.7.10 and the InFlite road cycling profile. From each graph we selected two closed paths with elevation samples and a common road node. The default traversal follows both paths. Riders can repeat either path at the shared junction.
* Place names and simplified outlines of nearby water came from [OpenFreeMap](https://openfreemap.org/) using [OpenMapTiles](https://openmaptiles.org/), zoom 11, [planet snapshot 20261214_190122_pt](https://tiles.openfreemap.org/planet/20261214_190122_pt). Place labels are a selection of nearby settlements. Outlines are clipped, simplified and omit islands and small bodies of water.
* The indoor simulation allows travel in either direction. It smooths gradients, resamples the road about every five metres and generates surrounding scenery. These routes are for virtual rides only. Outdoor riders must check access, direction restrictions and current conditions independently.

## Reading the data

Each region's `origin` is the common junction in longitude and latitude, in degrees. Each `ways` array contains successive signed deltas in triples. Accumulate from zero for each loop. The first number is east in decimetres, the second is south in decimetres, the third is elevation in quarter metres. The local projection uses 111,195 metres per degree of latitude, and 111,195 times the cosine of the origin latitude per degree of longitude. Towns and water outlines use absolute east and south in metres relative to the same origin.

The app serves these data with the ride code. Choosing a region or a junction needs no external mapping service. Private courses can be extended in memory and optionally saved separately on the device. The saved copy contains a name, projected course geometry and ride metadata. Treat this as private data since route shapes can be recognisable.

## Source segment checksums

| Segment | SHA-256 |
| --- | --- |
| E0_N35.rd5 | d7d1508f6b9eb5f83fc3e70e47cfaa3267f5603665c2017c3e98de73ff96a856 |
| E0_N40.rd5 | cc770d81fb17c48bbcf3b9b10a754fa6a0ad8877efed7c77d3bd8dfd2396b021 |
| E0_N50.rd5 | 9d27d697d83d694d7ee5959912a10eb952683243a9791fcaf219238e97396d8e |
| E5_N45.rd5 | 41a5307dbcb51f7aab548135f0b148983ef462bb4d47572cb384ab2204a23b0f |
| W5_N50.rd5 | 771075a96098524e809e72cdce69251d26140f29cfc8ecd79108aaafe396f385 |
