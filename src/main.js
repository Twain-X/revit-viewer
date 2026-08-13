import * as THREE from 'three';
// =====================================================
// DEVICE
// =====================================================

const isMobile =
    /Android|iPhone|iPad|iPod/i.test(
        navigator.userAgent
    );

console.log(
    'Device:',
    isMobile ? 'Mobile' : 'Desktop'
);

import {
    OrbitControls
} from 'three/examples/jsm/controls/OrbitControls.js';

import {
    GLTFLoader
} from 'three/examples/jsm/loaders/GLTFLoader.js';

import {
    RGBELoader
} from 'three/examples/jsm/loaders/RGBELoader.js';

import {
    Sky
} from 'three/examples/jsm/objects/Sky.js';


// =====================================================
// CONFIG
// =====================================================

const MODEL_URL =
    '/models/办公楼.glb';

const IFC_DATA_URL =
    '/data/ifc-data.json';

const GLB_MAP_URL =
    '/data/glb-map.json';


// HDR 环境
// 如果 public/hdri/architectural.hdr 存在，会优先使用
// 如果没有，则自动使用程序天空环境
const HDR_URL =
    '/hdri/architectural.hdr';


// =====================================================
// GLOBAL DATA
// =====================================================

let ifcData = {};
let glbMap = {};

let model = null;

let selectedObject = null;

let allBimElements = [];

let meshByGuid = {};

let bimMeshes = [];

let clickableMeshes = [];

let currentStorey = 'ALL';


// =====================================================
// THREE SCENE
// =====================================================

const scene =
    new THREE.Scene();


// =====================================================
// CAMERA
// =====================================================

const camera =
    new THREE.PerspectiveCamera(
        55,
        window.innerWidth /
            window.innerHeight,
        0.05,
        100000
    );

camera.position.set(
    50,
    40,
    50
);


// =====================================================
// RENDERER
// =====================================================

const renderer =
    new THREE.WebGLRenderer({

        antialias: true,

        alpha: false,

        powerPreference:
            'high-performance'

    });


renderer.setPixelRatio(
    isMobile
        ? 1
        : Math.min(
            window.devicePixelRatio,
            2
        )
);

renderer.setSize(
    window.innerWidth,
    window.innerHeight
);


// =====================================================
// COLOR MANAGEMENT
// =====================================================

renderer.outputColorSpace =
    THREE.SRGBColorSpace;


// =====================================================
// REALISTIC TONE MAPPING
// =====================================================

renderer.toneMapping =
    THREE.ACESFilmicToneMapping;

renderer.toneMappingExposure =
    1.15;


// =====================================================
// SHADOW
// =====================================================

renderer.shadowMap.enabled =
    !isMobile;

renderer.shadowMap.type =
    THREE.PCFSoftShadowMap;


// =====================================================
// PHYSICALLY CORRECT LIGHTING
// =====================================================

renderer.useLegacyLights =
    false;


// =====================================================
// DOM
// =====================================================

document.body.style.margin =
    '0';

document.body.style.padding =
    '0';

document.body.style.overflow =
    'hidden';

document.body.style.background =
    '#b9c7d5';

document.body.appendChild(
    renderer.domElement
);


// =====================================================
// CONTROLS
// =====================================================

const controls =
    new OrbitControls(
        camera,
        renderer.domElement
    );

controls.enableDamping =
    true;

controls.dampingFactor =
    0.07;

controls.screenSpacePanning =
    true;

controls.minDistance =
    0.1;

controls.maxDistance =
    100000;

controls.rotateSpeed =
    0.65;

controls.zoomSpeed =
    0.9;

controls.panSpeed =
    0.8;

controls.target.set(
    0,
    0,
    0
);


// =====================================================
// FOG
// =====================================================

scene.fog =
    new THREE.Fog(
        0xc8d5e2,
        150,
        800
    );


// =====================================================
// LIGHTS
// =====================================================


// 天空半球光
const hemiLight =
    new THREE.HemisphereLight(
        0xcfe8ff,
        0x53606b,
        isMobile ? 1.5 : 2.2
    );

scene.add(
    hemiLight
);


// 主太阳光
const sunLight =
    new THREE.DirectionalLight(
        0xfff4df,
        isMobile ? 2.5 : 4.0
    );

sunLight.position.set(
    120,
    180,
    100
);

sunLight.castShadow =
    !isMobile;


// 阴影质量
sunLight.shadow.mapSize.width =
    2048;

sunLight.shadow.mapSize.height =
    2048;

sunLight.shadow.camera.near =
    1;

sunLight.shadow.camera.far =
    1000;

sunLight.shadow.camera.left =
    -300;

sunLight.shadow.camera.right =
    300;

sunLight.shadow.camera.top =
    300;

sunLight.shadow.camera.bottom =
    -300;

sunLight.shadow.bias =
    -0.0002;

scene.add(
    sunLight
);


// 柔和填充光
const fillLight =
    new THREE.DirectionalLight(
        0xbfdcff,
        isMobile ? 0.6 : 1.0
    );

fillLight.position.set(
    -100,
    80,
    -100
);

scene.add(
    fillLight
);


// =====================================================
// INTERIOR LIGHTS
// =====================================================

// 室内暖光
const interiorWarm =
    new THREE.PointLight(
        0xffd7a0,
        80,
        120,
        2
    );

interiorWarm.position.set(
    0,
    5,
    0
);

scene.add(
    interiorWarm
);


// 室内冷光
const interiorCool =
    new THREE.PointLight(
        0xcfe8ff,
        60,
        100,
        2
    );

interiorCool.position.set(
    10,
    8,
    10
);

scene.add(
    interiorCool
);


// =====================================================
// SKY
// =====================================================

let sky = null;

function createSky() {

    sky =
        new Sky();

    sky.scale.setScalar(
        10000
    );

    scene.add(
        sky
    );

    const uniforms =
        sky.material.uniforms;

    // 太阳位置
    const sunPosition =
        new THREE.Vector3();

    sunPosition.setFromSphericalCoords(
        1,
        THREE.MathUtils.degToRad(72),
        THREE.MathUtils.degToRad(135)
    );

    uniforms
        .sunPosition
        .value
        .copy(
            sunPosition
        );

    uniforms.turbidity.value =
        7;

    uniforms.rayleigh.value =
        1.7;

    uniforms.mieCoefficient.value =
        0.004;

    uniforms.mieDirectionalG.value =
        0.82;
}


// =====================================================
// HDR ENVIRONMENT
// =====================================================

async function loadEnvironment() {

    // 手机端暂时跳过 HDR
    // 防止 iPhone 在加载大型环境纹理时增加 GPU / 内存压力

    if (isMobile) {

        console.log(
            'Mobile device: skip HDR'
        );

        return;

    }

    console.log(
        'Loading HDR environment...'
    );

    try {

        const loader =
            new RGBELoader();

        const texture =
            await loader.loadAsync(
                HDR_URL
            );

        texture.mapping =
            THREE.EquirectangularReflectionMapping;

        scene.environment =
            texture;

        scene.background =
            texture;

        console.log(
            'HDR environment loaded'
        );

        // HDR 下稍微降低直接光
        sunLight.intensity =
            3.2;

        hemiLight.intensity =
            1.4;

        renderer.toneMappingExposure =
            1.05;

        if (sky) {

            sky.visible =
                false;

        }

    } catch (error) {

        console.warn(
            'HDR unavailable, using procedural sky:',
            error
        );

        createSky();

        renderer.toneMappingExposure =
            1.15;

    }
}


// =====================================================
// RAYCASTER
// =====================================================

const raycaster =
    new THREE.Raycaster();

const mouse =
    new THREE.Vector2();


// =====================================================
// LEFT PANEL
// =====================================================

const leftPanel =
    document.createElement(
        'div'
    );

leftPanel.id =
    'bim-left-panel';

leftPanel.style.position =
    'fixed';

leftPanel.style.left =
    '0';

leftPanel.style.top =
    '0';

leftPanel.style.width =
    '360px';

leftPanel.style.height =
    '100vh';

leftPanel.style.background =
    'rgba(248,250,252,0.97)';

leftPanel.style.boxShadow =
    '4px 0 20px rgba(0,0,0,0.18)';

leftPanel.style.zIndex =
    '1000';

leftPanel.style.boxSizing =
    'border-box';

leftPanel.style.fontFamily =
    'Arial, Microsoft YaHei, sans-serif';

leftPanel.style.display =
    'flex';

leftPanel.style.flexDirection =
    'column';

leftPanel.innerHTML = `

<div style="
    padding:16px;
    border-bottom:1px solid #d8dee5;
    background:#ffffff;
">

    <div style="
        display:flex;
        align-items:center;
        justify-content:space-between;
        margin-bottom:12px;
    ">

        <div>

            <div style="
                font-size:20px;
                font-weight:bold;
                color:#182230;
            ">
                BIM Viewer
            </div>

            <div style="
                margin-top:3px;
                color:#7b8794;
                font-size:11px;
            ">
                Architectural Visualization
            </div>

        </div>

        <button
            id="clearSelection"
            style="
                border:1px solid #cbd5df;
                background:#fff;
                border-radius:6px;
                padding:6px 10px;
                cursor:pointer;
            "
        >
            清除
        </button>

    </div>


    <input
        id="bimSearch"
        type="text"
        placeholder="搜索构件名称 / 类型 / GUID"
        style="
            width:100%;
            height:38px;
            box-sizing:border-box;
            padding:8px 10px;
            border:1px solid #cbd5df;
            border-radius:6px;
            font-size:14px;
            outline:none;
            background:#fff;
        "
    />


    <div style="
        margin-top:14px;
    ">

        <div style="
            font-size:12px;
            color:#697586;
            margin-bottom:7px;
            font-weight:bold;
        ">
            楼层
        </div>

        <div
            id="floorButtons"
            style="
                display:grid;
                grid-template-columns:
                    repeat(3,1fr);
                gap:6px;
            "
        >

            <button
                class="floor-button active"
                data-storey="ALL"
            >
                ALL
            </button>

            <button
                class="floor-button"
                data-storey="NGL"
            >
                NGL
            </button>

            <button
                class="floor-button"
                data-storey="GR1"
            >
                GR1
            </button>

            <button
                class="floor-button"
                data-storey="1st"
            >
                1st
            </button>

            <button
                class="floor-button"
                data-storey="2nd"
            >
                2nd
            </button>

            <button
                class="floor-button"
                data-storey="3rd"
            >
                3rd
            </button>

        </div>

    </div>


    <div
        id="bimCount"
        style="
            margin-top:12px;
            font-size:12px;
            color:#667085;
        "
    >
        正在加载...
    </div>

</div>


<div style="
    padding:10px 14px 7px;
    color:#667085;
    font-size:11px;
    font-weight:bold;
    border-bottom:1px solid #e2e8f0;
    background:#f8fafc;
">
    MODEL TREE
</div>


<div
    id="bimList"
    style="
        flex:1;
        overflow-y:auto;
        overflow-x:hidden;
        background:#fff;
    "
></div>

`;

document.body.appendChild(
    leftPanel
);


// =====================================================
// FLOOR BUTTON STYLE
// =====================================================

const floorStyle =
    document.createElement(
        'style'
    );

floorStyle.textContent = `

.floor-button {

    border:1px solid #cbd5df;

    background:#ffffff;

    color:#344054;

    border-radius:5px;

    padding:7px 4px;

    cursor:pointer;

    font-size:12px;

    transition:all .15s;

}

.floor-button:hover {

    background:#edf5ff;

    border-color:#1677ff;

}

.floor-button.active {

    background:#1677ff;

    color:#fff;

    border-color:#1677ff;

    font-weight:bold;

}

.bim-tree-storey {

    border-bottom:1px solid #e7ebef;

}

.bim-tree-storey-header {

    padding:9px 12px;

    background:#f8fafc;

    cursor:pointer;

    font-size:12px;

    font-weight:bold;

    color:#344054;

    display:flex;

    align-items:center;

    gap:6px;

}

.bim-tree-storey-header:hover {

    background:#edf5ff;

}

.bim-tree-arrow {

    width:14px;

    color:#667085;

}

.bim-tree-element {

    padding:9px 12px 9px 30px;

    border-top:1px solid #f0f2f4;

    cursor:pointer;

    background:#fff;

}

.bim-tree-element:hover {

    background:#edf5ff;

}

.bim-tree-name {

    font-size:12px;

    color:#1d2939;

    font-weight:600;

    line-height:1.45;

}

.bim-tree-type {

    margin-top:3px;

    font-size:10px;

    color:#98a2b3;

}

.bim-tree-level {

    margin-top:3px;

    font-size:10px;

    color:#1677ff;

}

`;

document.head.appendChild(
    floorStyle
);


// =====================================================
// RIGHT INFORMATION PANEL
// =====================================================

const infoPanel =
    document.createElement(
        'div'
    );

infoPanel.id =
    'bim-info-panel';

infoPanel.style.position =
    'fixed';

infoPanel.style.right =
    '0';

infoPanel.style.top =
    '0';

infoPanel.style.width =
    '390px';

infoPanel.style.height =
    '100vh';

infoPanel.style.background =
    'rgba(248,250,252,0.97)';

infoPanel.style.boxShadow =
    '-4px 0 20px rgba(0,0,0,0.18)';

infoPanel.style.zIndex =
    '1000';

infoPanel.style.boxSizing =
    'border-box';

infoPanel.style.fontFamily =
    'Arial, Microsoft YaHei, sans-serif';

infoPanel.style.overflowY =
    'auto';

infoPanel.innerHTML = `

<div style="
    padding:22px;
">

    <div style="
        font-size:20px;
        font-weight:bold;
        color:#182230;
    ">
        BIM Information
    </div>

    <div style="
        margin-top:8px;
        color:#7b8794;
        font-size:13px;
    ">
        点击模型中的构件查看 BIM 信息
    </div>

</div>

`;

document.body.appendChild(
    infoPanel
);


// =====================================================
// ESCAPE HTML
// =====================================================

function escapeHtml(
    value
) {

    return String(
        value ?? ''
    )
        .replace(
            /&/g,
            '&amp;'
        )
        .replace(
            /</g,
            '&lt;'
        )
        .replace(
            />/g,
            '&gt;'
        )
        .replace(
            /"/g,
            '&quot;'
        )
        .replace(
            /'/g,
            '&#039;'
        );

}


// =====================================================
// FORMAT VALUE
// =====================================================

function formatValue(
    value
) {

    if (
        value === null ||
        value === undefined
    ) {

        return '-';

    }

    if (
        typeof value ===
        'boolean'
    ) {

        return value
            ? 'Yes'
            : 'No';

    }

    if (
        typeof value ===
        'number'
    ) {

        return Number(
            value.toFixed(3)
        );

    }

    if (
        typeof value ===
        'object'
    ) {

        try {

            return JSON.stringify(
                value
            );

        } catch {

            return String(
                value
            );

        }

    }

    return String(
        value
    );

}


// =====================================================
// GET GLB UUID
// =====================================================

function getUuidFromMesh(
    object
) {

    let current =
        object;

    while (
        current
    ) {

        const name =
            current.name || '';

        const match =
            name.match(
                /product-([0-9a-fA-F-]{36})-body/
            );

        if (
            match
        ) {

            return match[1];

        }

        current =
            current.parent;

    }

    return null;

}


// =====================================================
// GET MATERIALS
// =====================================================

function getMaterials(
    object
) {

    if (
        !object.material
    ) {

        return [];

    }

    if (
        Array.isArray(
            object.material
        )
    ) {

        return object.material;

    }

    return [
        object.material
    ];

}


// =====================================================
// REALISTIC MATERIAL ENHANCEMENT
// =====================================================

function enhanceMaterial(
    material,
    object
) {

    if (
        !material
    ) {

        return;

    }


    if (
        !material.isMeshStandardMaterial &&
        !material.isMeshPhysicalMaterial
    ) {

        return;

    }


    // -------------------------------------------------
    // 保持 GLB 原始纹理
    // -------------------------------------------------

    if (
        material.map
    ) {

        material.map.colorSpace =
            THREE.SRGBColorSpace;

    }


    if (
        material.emissiveMap
    ) {

        material.emissiveMap.colorSpace =
            THREE.SRGBColorSpace;

    }


    // -------------------------------------------------
    // 纹理质量
    // -------------------------------------------------

    if (
        material.map
    ) {

        material.map.anisotropy =
            renderer.capabilities
                .getMaxAnisotropy();

    }


    // -------------------------------------------------
    // Roughness
    // -------------------------------------------------

    if (
        material.roughness ===
        undefined
    ) {

        material.roughness =
            0.65;

    }


    // -------------------------------------------------
    // Metalness
    // -------------------------------------------------

    if (
        material.metalness ===
        undefined
    ) {

        material.metalness =
            0;

    }


    // -------------------------------------------------
    // 根据构件名称识别材质
    // -------------------------------------------------

    const name =
        (
            object.name ||
            ''
        ).toLowerCase();

    const materialName =
        (
            material.name ||
            ''
        ).toLowerCase();

    const combined =
        name + ' ' +
        materialName;


    // =================================================
    // GLASS
    // =================================================

    if (
        combined.includes('glass') ||
        combined.includes('玻璃') ||
        combined.includes('window') ||
        combined.includes('窗')
    ) {

        if (
            material.color
        ) {

            material.color.lerp(
                new THREE.Color(
                    0x9fc7df
                ),
                0.25
            );

        }

        material.metalness =
            Math.min(
                material.metalness,
                0.15
            );

        material.roughness =
            Math.min(
                material.roughness,
                0.12
            );

        if (
            material.isMeshPhysicalMaterial
        ) {

            material.transmission =
                0.65;

            material.thickness =
                0.04;

            material.ior =
                1.45;

        }

        material.transparent =
            true;

        material.opacity =
            Math.min(
                material.opacity ||
                1,
                0.72
            );

    }


    // =================================================
    // METAL
    // =================================================

    if (
        combined.includes('metal') ||
        combined.includes('铝') ||
        combined.includes('钢') ||
        combined.includes('steel') ||
        combined.includes('aluminium')
    ) {

        material.metalness =
            0.85;

        material.roughness =
            0.25;

    }


    // =================================================
    // CONCRETE
    // =================================================

    if (
        combined.includes('concrete') ||
        combined.includes('混凝土') ||
        combined.includes('cement')
    ) {

        material.metalness =
            0;

        material.roughness =
            0.82;

    }


    // =================================================
    // WALL
    // =================================================

    if (
        combined.includes('wall') ||
        combined.includes('墙')
    ) {

        material.metalness =
            0;

        material.roughness =
            0.78;

    }


    // =================================================
    // WOOD
    // =================================================

    if (
        combined.includes('wood') ||
        combined.includes('木')
    ) {

        material.metalness =
            0;

        material.roughness =
            0.5;

    }


    material.needsUpdate =
        true;

}


// =====================================================
// ENHANCE MODEL MATERIALS
// =====================================================

function enhanceModelMaterials() {

    if (
        !model
    ) {

        return;

    }

    model.traverse(
        object => {

            if (
                !object.isMesh
            ) {

                return;

            }

            object.castShadow =
                true;

            object.receiveShadow =
                true;


            const materials =
                getMaterials(
                    object
                );


            materials.forEach(
                material => {

                    enhanceMaterial(
                        material,
                        object
                    );

                }
            );

        }
    );

}


// =====================================================
// HIGHLIGHT
// =====================================================

function highlightObject(
    object
) {

    clearHighlight();

    selectedObject =
        object;


    const materials =
        getMaterials(
            object
        );


    object.userData
        .originalColors =
        materials.map(
            material => {

                if (
                    material.color
                ) {

                    return material.color.clone();

                }

                return null;

            }
        );


    materials.forEach(
        material => {

            if (
                material.color
            ) {

                material.color.set(
                    0xffc107
                );

            }

        }
    );

}


// =====================================================
// CLEAR HIGHLIGHT
// =====================================================

function clearHighlight() {

    if (
        !selectedObject
    ) {

        return;

    }


    const materials =
        getMaterials(
            selectedObject
        );


    const colors =
        selectedObject
            .userData
            .originalColors;


    if (
        colors
    ) {

        materials.forEach(
            (
                material,
                index
            ) => {

                if (
                    material.color &&
                    colors[index]
                ) {

                    material.color.copy(
                        colors[index]
                    );

                }

            }
        );

    }


    selectedObject =
        null;

}


// =====================================================
// SHOW BIM INFORMATION
// =====================================================

function showBimInformation(
    object
) {

    const uuid =
        getUuidFromMesh(
            object
        );


    console.log(
        '================================'
    );

    console.log(
        'Selected Mesh:',
        object.name
    );

    console.log(
        'GLB UUID:',
        uuid
    );


    if (
        !uuid
    ) {

        infoPanel.innerHTML = `

<div style="
    padding:22px;
">

    <h2>
        BIM Information
    </h2>

    <p style="
        color:#d97706;
    ">
        未找到 GLB UUID
    </p>

</div>

`;

        return;

    }


    const normalizedUuid =
        uuid.toLowerCase();


    const ifcGuid =
        glbMap[
            normalizedUuid
        ];


    console.log(
        'IFC GUID:',
        ifcGuid
    );


    if (
        !ifcGuid
    ) {

        infoPanel.innerHTML = `

<div style="
    padding:22px;
">

    <h2>
        BIM Information
    </h2>

    <hr>

    <div style="
        color:#777;
        font-size:12px;
    ">
        GLB UUID
    </div>

    <div style="
        margin-top:6px;
        word-break:break-all;
        font-size:12px;
    ">
        ${escapeHtml(uuid)}
    </div>

    <p style="
        color:#d97706;
    ">
        GLB 映射表中没有找到该构件。
    </p>

</div>

`;

        return;

    }


    const element =
        ifcData[
            ifcGuid
        ];


    console.log(
        'IFC Element:',
        element
    );


    if (
        !element
    ) {

        infoPanel.innerHTML = `

<div style="
    padding:22px;
">

    <h2>
        BIM Information
    </h2>

    <hr>

    <div>
        IFC GUID
    </div>

    <div style="
        margin-top:6px;
        word-break:break-all;
        font-size:12px;
    ">
        ${escapeHtml(
            ifcGuid
        )}
    </div>

    <p style="
        color:#d97706;
    ">
        IFC 数据中没有找到该构件。
    </p>

</div>

`;

        return;

    }


    let html = `

<div style="
    padding:22px;
">

    <div style="
        font-size:20px;
        font-weight:bold;
        color:#182230;
        margin-bottom:15px;
    ">
        BIM Information
    </div>


    <div style="
        background:linear-gradient(
            135deg,
            #edf5ff,
            #f7faff
        );
        padding:14px;
        border-radius:8px;
        margin-bottom:18px;
        border:1px solid #d9e7f8;
    ">

        <div style="
            color:#667085;
            font-size:11px;
        ">
            IFC TYPE
        </div>

        <div style="
            margin-top:5px;
            font-size:17px;
            font-weight:bold;
            color:#1677ff;
        ">
            ${escapeHtml(
                element.type ||
                '-'
            )}
        </div>

    </div>


    <h3>
        Basic Information
    </h3>


    <table style="
        width:100%;
        border-collapse:collapse;
        font-size:13px;
    ">


        <tr>

            <td style="
                padding:8px 3px;
                width:90px;
                color:#777;
                vertical-align:top;
            ">
                Name
            </td>

            <td style="
                padding:8px 3px;
                word-break:break-word;
            ">
                ${escapeHtml(
                    element.name ||
                    '-'
                )}
            </td>

        </tr>


        <tr>

            <td style="
                padding:8px 3px;
                color:#777;
                vertical-align:top;
            ">
                IFC GUID
            </td>

            <td style="
                padding:8px 3px;
                word-break:break-all;
                font-size:11px;
            ">
                ${escapeHtml(
                    element.guid ||
                    ifcGuid
                )}
            </td>

        </tr>


        <tr>

            <td style="
                padding:8px 3px;
                color:#777;
            ">
                Level
            </td>

            <td style="
                padding:8px 3px;
                font-weight:bold;
                color:#1677ff;
            ">
                ${escapeHtml(
                    element.storey ||
                    '-'
                )}
            </td>

        </tr>


        <tr>

            <td style="
                padding:8px 3px;
                color:#777;
            ">
                Description
            </td>

            <td style="
                padding:8px 3px;
                word-break:break-word;
            ">
                ${escapeHtml(
                    element.description ||
                    '-'
                )}
            </td>

        </tr>

    </table>

`;


    const properties =
        element.properties ||
        {};


    for (
        const psetName
        in properties
    ) {

        const pset =
            properties[
                psetName
            ];


        html += `

<hr style="
    border:none;
    border-top:1px solid #ddd;
    margin:20px 0;
">


<h3 style="
    margin-bottom:8px;
    font-size:15px;
">
    ${escapeHtml(
        psetName
    )}
</h3>


<table style="
    width:100%;
    border-collapse:collapse;
    font-size:13px;
">

`;


        for (
            const propertyName
            in pset
        ) {

            html += `

<tr>

    <td style="
        width:48%;
        padding:7px 3px;
        color:#666;
        vertical-align:top;
        border-bottom:1px solid #eee;
    ">
        ${escapeHtml(
            propertyName
        )}
    </td>

    <td style="
        padding:7px 3px;
        font-weight:bold;
        word-break:break-word;
        vertical-align:top;
        border-bottom:1px solid #eee;
    ">
        ${escapeHtml(
            formatValue(
                pset[
                    propertyName
                ]
            )
        )}
    </td>

</tr>

`;

        }


        html += `
</table>
`;

    }


    html += `
</div>
`;


    infoPanel.innerHTML =
        html;

}


// =====================================================
// FOCUS OBJECT
// =====================================================

function focusObject(
    object
) {

    if (
        !object
    ) {

        return;

    }


    const box =
        new THREE.Box3()
            .setFromObject(
                object
            );


    const center =
        box.getCenter(
            new THREE.Vector3()
        );


    const size =
        box.getSize(
            new THREE.Vector3()
        );


    const maxSize =
        Math.max(
            size.x,
            size.y,
            size.z,
            1
        );


    const distance =
        Math.max(
            maxSize * 4,
            3
        );


    const direction =
        new THREE.Vector3(
            1,
            0.8,
            1
        ).normalize();


    camera.position.copy(
        center.clone()
            .add(
                direction.multiplyScalar(
                    distance
                )
            )
    );


    controls.target.copy(
        center
    );


    controls.update();

}


// =====================================================
// SELECT OBJECT
// =====================================================

function selectObject(
    object
) {

    if (
        !object
    ) {

        return;

    }


    highlightObject(
        object
    );


    showBimInformation(
        object
    );


    focusObject(
        object
    );

}


// =====================================================
// GET IFC GUID
// =====================================================

function getIfcGuidFromMesh(
    object
) {

    const uuid =
        getUuidFromMesh(
            object
        );


    if (
        !uuid
    ) {

        return null;

    }


    return glbMap[
        uuid.toLowerCase()
    ] || null;

}


// =====================================================
// SELECT BY GUID
// =====================================================

function selectElementByGuid(
    guid
) {

    const object =
        meshByGuid[
            guid
        ];


    if (
        !object
    ) {

        console.warn(
            'No GLB mesh for IFC GUID:',
            guid
        );

        return;

    }


    const element =
        ifcData[
            guid
        ];


    if (
        element &&
        element.storey &&
        currentStorey !== 'ALL' &&
        element.storey !==
            currentStorey
    ) {

        setStorey(
            element.storey
        );

    }


    selectObject(
        object
    );

}


// =====================================================
// STOREY
// =====================================================

function setStorey(
    storey
) {

    currentStorey =
        storey;


    document
        .querySelectorAll(
            '.floor-button'
        )
        .forEach(
            button => {

                if (
                    button.dataset.storey ===
                    storey
                ) {

                    button.classList.add(
                        'active'
                    );

                } else {

                    button.classList.remove(
                        'active'
                    );

                }

            }
        );


    bimMeshes.forEach(
        item => {

            const element =
                ifcData[
                    item.ifcGuid
                ];


            if (
                !element
            ) {

                item.object.visible =
                    storey === 'ALL';

                return;

            }


            const elementStorey =
                element.storey ||
                null;


            if (
                storey === 'ALL'
            ) {

                item.object.visible =
                    true;

            } else {

                item.object.visible =
                    elementStorey ===
                    storey;

            }

        }
    );


    updateBimList(
        document.getElementById(
            'bimSearch'
        )?.value || ''
    );


    if (
        selectedObject
    ) {

        const guid =
            getIfcGuidFromMesh(
                selectedObject
            );


        if (
            guid
        ) {

            const selected =
                ifcData[
                    guid
                ];


            if (
                storey !== 'ALL' &&
                selected &&
                selected.storey !==
                    storey
            ) {

                clearHighlight();

            }

        }

    }

}


// =====================================================
// BUILD BIM ELEMENTS
// =====================================================

function buildBimElements() {

    allBimElements = [];


    for (
        const guid
        in meshByGuid
    ) {

        const element =
            ifcData[
                guid
            ];


        if (
            !element
        ) {

            continue;

        }


        allBimElements.push({

            guid,

            type:
                element.type ||
                '',

            name:
                element.name ||
                '',

            storey:
                element.storey ||
                null

        });

    }


    allBimElements.sort(
        (
            a,
            b
        ) => {

            return a.name.localeCompare(
                b.name,
                'zh-CN'
            );

        }
    );


    console.log(
        'Clickable BIM elements:',
        allBimElements.length
    );


    updateBimList('');

}


// =====================================================
// UPDATE MODEL TREE
// =====================================================

function updateBimList(
    searchText
) {

    const list =
        document.getElementById(
            'bimList'
        );


    const count =
        document.getElementById(
            'bimCount'
        );


    if (
        !list ||
        !count
    ) {

        return;

    }


    const keyword =
        searchText
            .trim()
            .toLowerCase();


    let results =
        allBimElements.filter(
            element => {

                if (
                    currentStorey ===
                    'ALL'
                ) {

                    return true;

                }


                return (
                    element.storey ===
                    currentStorey
                );

            }
        );


    if (
        keyword
    ) {

        results =
            results.filter(
                element => {

                    return (

                        element.name
                            .toLowerCase()
                            .includes(
                                keyword
                            )

                        ||

                        element.type
                            .toLowerCase()
                            .includes(
                                keyword
                            )

                        ||

                        element.guid
                            .toLowerCase()
                            .includes(
                                keyword
                            )

                    );

                }
            );

    }


    count.textContent =
        `楼层：${currentStorey}  |  构件：${results.length}`;


    list.innerHTML =
        '';


    // =================================================
    // 按楼层构建模型树
    // =================================================

    const groups =
        {};


    results.forEach(
        element => {

            const storey =
                element.storey ||
                'No Level';


            if (
                !groups[
                    storey
                ]
            ) {

                groups[
                    storey
                ] = [];

            }


            groups[
                storey
            ].push(
                element
            );

        }
    );


    const order = [
        'NGL',
        'GR1',
        '1st',
        '2nd',
        '3rd',
        'No Level'
    ];


    const sortedStoreys =
        Object.keys(
            groups
        ).sort(
            (
                a,
                b
            ) => {

                const ia =
                    order.indexOf(a);

                const ib =
                    order.indexOf(b);

                if (
                    ia === -1 &&
                    ib === -1
                ) {

                    return a.localeCompare(
                        b
                    );

                }

                if (
                    ia === -1
                ) {

                    return 1;

                }

                if (
                    ib === -1
                ) {

                    return -1;

                }

                return ia - ib;

            }
        );


    let displayed =
        0;


    sortedStoreys.forEach(
        storey => {

            const group =
                groups[
                    storey
                ];


            const storeyContainer =
                document.createElement(
                    'div'
                );

            storeyContainer.className =
                'bim-tree-storey';


            const header =
                document.createElement(
                    'div'
                );

            header.className =
                'bim-tree-storey-header';


            header.innerHTML = `

<span
    class="bim-tree-arrow"
>
    ▼
</span>

<span>
    ${escapeHtml(
        storey
    )}
</span>

<span style="
    margin-left:auto;
    color:#98a2b3;
    font-weight:normal;
">
    ${group.length}
</span>

`;


            const children =
                document.createElement(
                    'div'
                );


            group
                .slice(
                    0,
                    500
                )
                .forEach(
                    element => {

                        displayed++;


                        const item =
                            document.createElement(
                                'div'
                            );


                        item.className =
                            'bim-tree-element';


                        item.innerHTML = `

<div class="
    bim-tree-name
">
    ${escapeHtml(
        element.name ||
        '(Unnamed)'
    )}
</div>

<div class="
    bim-tree-type
">
    ${escapeHtml(
        element.type
    )}
</div>

<div class="
    bim-tree-level
">
    ${escapeHtml(
        element.storey ||
        'No Level'
    )}
</div>

`;


                        item.addEventListener(
                            'click',
                            () => {

                                selectElementByGuid(
                                    element.guid
                                );

                            }
                        );


                        children.appendChild(
                            item
                        );

                    }
                );


            header.addEventListener(
                'click',
                () => {

                    const visible =
                        children.style.display !==
                        'none';


                    if (
                        visible
                    ) {

                        children.style.display =
                            'none';

                        header
                            .querySelector(
                                '.bim-tree-arrow'
                            )
                            .textContent =
                            '▶';

                    } else {

                        children.style.display =
                            'block';

                        header
                            .querySelector(
                                '.bim-tree-arrow'
                            )
                            .textContent =
                            '▼';

                    }

                }
            );


            storeyContainer.appendChild(
                header
            );

            storeyContainer.appendChild(
                children
            );


            list.appendChild(
                storeyContainer
            );

        }
    );


    if (
        displayed === 0
    ) {

        list.innerHTML = `

<div style="
    padding:35px 15px;
    text-align:center;
    color:#98a2b3;
    font-size:13px;
">
    当前没有匹配构件
</div>

`;

    }

}


// =====================================================
// SEARCH
// =====================================================

document.addEventListener(
    'input',
    event => {

        if (
            event.target.id ===
            'bimSearch'
        ) {

            updateBimList(
                event.target.value
            );

        }

    }
);


// =====================================================
// FLOOR BUTTONS
// =====================================================

document
    .querySelectorAll(
        '.floor-button'
    )
    .forEach(
        button => {

            button.addEventListener(
                'click',
                () => {

                    setStorey(
                        button.dataset.storey
                    );

                }
            );

        }
    );


// =====================================================
// CLEAR
// =====================================================

document
    .getElementById(
        'clearSelection'
    )
    .addEventListener(
        'click',
        () => {

            clearHighlight();


            infoPanel.innerHTML = `

<div style="
    padding:22px;
">

    <div style="
        font-size:20px;
        font-weight:bold;
    ">
        BIM Information
    </div>

    <div style="
        margin-top:8px;
        color:#777;
        font-size:13px;
    ">
        点击模型中的构件查看 BIM 信息
    </div>

</div>

`;

        }
    );


// =====================================================
// MODEL CLICK
// =====================================================

window.addEventListener(
    'click',
    event => {

        if (
            event.clientX <
            360
        ) {

            return;

        }


        if (
            event.clientX >
            window.innerWidth -
            390
        ) {

            return;

        }


        mouse.x =
            (
                event.clientX /
                window.innerWidth
            ) * 2 - 1;


        mouse.y =
            -(
                event.clientY /
                window.innerHeight
            ) * 2 + 1;


        raycaster.setFromCamera(
            mouse,
            camera
        );


        if (
            !model
        ) {

            return;

        }




        const visibleMeshes =
    clickableMeshes.filter(
        object =>
            object.visible
    );

const hits =
    raycaster.intersectObjects(
        visibleMeshes,
        false
    );


        if (
            hits.length === 0
        ) {

            return;

        }


        selectObject(
            hits[0].object
        );

    }
);


// =====================================================
// ESC
// =====================================================

window.addEventListener(
    'keydown',
    event => {

        if (
            event.key ===
            'Escape'
        ) {

            clearHighlight();

            infoPanel.innerHTML = `

<div style="
    padding:22px;
">

    <div style="
        font-size:20px;
        font-weight:bold;
    ">
        BIM Information
    </div>

    <div style="
        margin-top:8px;
        color:#777;
    ">
        已取消选择
    </div>

</div>

`;

        }

    }
);


// =====================================================
// LOAD BIM DATA
// =====================================================

async function loadBimData() {

    console.log(
        'Loading BIM data...'
    );


    try {

        const [
            ifcResponse,
            mapResponse
        ] =
            await Promise.all([

                fetch(
                    IFC_DATA_URL
                ),

                fetch(
                    GLB_MAP_URL
                )

            ]);


        if (
            !ifcResponse.ok
        ) {

            throw new Error(
                'ifc-data.json loading failed'
            );

        }


        if (
            !mapResponse.ok
        ) {

            throw new Error(
                'glb-map.json loading failed'
            );

        }


        ifcData =
            await ifcResponse.json();


        glbMap =
            await mapResponse.json();


        console.log(
            'IFC data loaded:',
            Object.keys(
                ifcData
            ).length
        );


        console.log(
            'UUID index:',
            Object.keys(
                glbMap
            ).length
        );


    } catch (
        error
    ) {

        console.error(
            'BIM data loading failed:',
            error
        );

    }

}


// =====================================================
// LOAD MODEL
// =====================================================

function loadModel() {

    const loader =
        new GLTFLoader();


    loader.load(

        MODEL_URL,


        gltf => {

            console.log(
                'GLB loaded successfully'
            );


            model =
                gltf.scene;


            scene.add(
                model
            );


            // =========================================
            // MODEL BOUNDS
            // =========================================

            const box =
                new THREE.Box3()
                    .setFromObject(
                        model
                    );


            const center =
                box.getCenter(
                    new THREE.Vector3()
                );


            const size =
                box.getSize(
                    new THREE.Vector3()
                );


            console.log(
                'Model size:',
                size
            );


            // =========================================
            // CENTER MODEL
            // =========================================

            model.position.x -=
                center.x;

            model.position.y -=
                center.y;

            model.position.z -=
                center.z;


            // =========================================
            // MATERIAL
            // =========================================

            enhanceModelMaterials();


            // =========================================
            // CAMERA
            // =========================================

            const maxSize =
                Math.max(
                    size.x,
                    size.y,
                    size.z
                );


            camera.position.set(
                maxSize * 1.25,
                maxSize * 0.9,
                maxSize * 1.25
            );


            controls.target.set(
                0,
                0,
                0
            );


            controls.update();


            // =========================================
            // BUILD GLB → IFC INDEX
            // =========================================

            let meshCount =
                0;

            let mappedCount =
                0;


            model.traverse(
    object => {

        if (
            !object.isMesh
        ) {

            return;

        }

        meshCount++;

        clickableMeshes.push(
            object
        );


                    const uuid =
                        getUuidFromMesh(
                            object
                        );


                    if (
                        !uuid
                    ) {

                        return;

                    }


                    const ifcGuid =
                        glbMap[
                            uuid.toLowerCase()
                        ];


                    if (
                        !ifcGuid
                    ) {

                        return;

                    }


                    meshByGuid[
                        ifcGuid
                    ] =
                        object;


                    bimMeshes.push({

                        object,

                        ifcGuid

                    });


                    mappedCount++;

                }
            );


            console.log(
                'Mesh count:',
                meshCount
            );


            console.log(
                'Mapped mesh count:',
                mappedCount
            );


            // =========================================
            // BUILD MODEL TREE
            // =========================================

            buildBimElements();


            // =========================================
            // DEFAULT
            // =========================================

            setStorey(
                'ALL'
            );


            console.log(
                'Realistic BIM Viewer ready'
            );

        },


        progress => {

            if (
                progress.total
            ) {

                const percent =
                    (
                        progress.loaded /
                        progress.total
                    ) * 100;


                console.log(
                    `GLB loading: ${percent.toFixed(1)}%`
                );

            }

        },


        error => {

            console.error(
                'GLB loading failed:',
                error
            );

        }

    );

}


// =====================================================
// START
// =====================================================

async function start() {

    // 先建立程序天空
    // HDR 成功后会自动替换
    createSky();


    // BIM 数据
    await loadBimData();


    // HDR 环境
    await loadEnvironment();


    // GLB
    loadModel();

}


// =====================================================
// ANIMATION
// =====================================================

function animate() {

    requestAnimationFrame(
        animate
    );


    controls.update();


    renderer.render(
        scene,
        camera
    );

}


animate();


// =====================================================
// RESIZE
// =====================================================

window.addEventListener(
    'resize',
    () => {

        camera.aspect =
            window.innerWidth /
            window.innerHeight;


        camera.updateProjectionMatrix();


        renderer.setSize(
            window.innerWidth,
            window.innerHeight
        );

    }
);


// =====================================================
// START APP
// =====================================================

start();