(function () {
  'use strict';
  const TP = (window.TP = window.TP || {});

  TP.DATA = {
    CURRENCIES: [
      { code: 'TWD', label: '新台幣 TWD' },
      { code: 'JPY', label: '日圓 JPY' },
      { code: 'USD', label: '美元 USD' },
      { code: 'EUR', label: '歐元 EUR' },
      { code: 'KRW', label: '韓元 KRW' },
      { code: 'THB', label: '泰銖 THB' },
      { code: 'HKD', label: '港幣 HKD' },
      { code: 'CNY', label: '人民幣 CNY' },
      { code: 'GBP', label: '英鎊 GBP' },
      { code: 'SGD', label: '新加坡幣 SGD' },
      { code: 'AUD', label: '澳幣 AUD' },
      { code: 'MYR', label: '馬幣 MYR' },
      { code: 'VND', label: '越南盾 VND' }
    ],

    DEFAULT_RATES: {
      TWD: 1, JPY: 0.215, USD: 32.2, EUR: 34.8, KRW: 0.0235,
      THB: 0.91, HKD: 4.12, CNY: 4.45, GBP: 40.8, SGD: 23.9,
      AUD: 21.2, MYR: 6.85, VND: 0.00128
    },

    CATEGORIES: [
      { key: 'clothing',   label: '衣',         color: '#F472B6' },
      { key: 'food',       label: '食',         color: '#FB923C' },
      { key: 'stay',       label: '住',         color: '#60A5FA' },
      { key: 'transport',  label: '行',         color: '#34D399' },
      { key: 'attraction', label: '景點／娛樂', color: '#A78BFA' },
      { key: 'shopping',   label: '購物',       color: '#FBBF24' },
      { key: 'other',      label: '其他',       color: '#94A3B8' }
    ],

    ITEM_TYPES: [
      { key: 'attraction', label: '景點', icon: '📍', color: '#A78BFA', category: 'attraction' },
      { key: 'food',       label: '飲食', icon: '🍽️', color: '#FB923C', category: 'food' },
      { key: 'shopping',   label: '購物', icon: '🛍️', color: '#FBBF24', category: 'shopping' },
      { key: 'transport',  label: '交通', icon: '🚌', color: '#34D399', category: 'transport' }
    ],

    TYPE_EXTRA_FIELDS: {
      attraction: [
        { key: 'booking',      label: '預約方式／門票連結', type: 'text' },
        { key: 'ticketPrice',  label: '門票價格',           type: 'number', min: 0 },
        { key: 'openingHours', label: '營業時間',           type: 'text' },
        { key: 'recommended',  label: '推薦活動',           type: 'textarea', full: true }
      ],
      food: [
        { key: 'rating',       label: '網絡評價',           type: 'text' },
        { key: 'ratingUrl',    label: '評價來源連結',       type: 'text' },
        { key: 'recommended',  label: '推薦食物／飲品',     type: 'textarea', full: true },
        { key: 'openingHours', label: '營業時間',           type: 'text' },
        { key: 'needBooking',  label: '是否需要預約',       type: 'checkbox' }
      ],
      shopping: [
        { key: 'recommended',  label: '推薦門店或餐廳',     type: 'textarea', full: true },
        { key: 'openingHours', label: '營業時間',           type: 'text' },
        { key: 'shoppingList', label: '購物清單',           type: 'textarea', full: true }
      ],
      transport: [
        { key: 'transportMode', label: '交通方式',           type: 'text' },
        { key: 'fromPlace',     label: '上車點',             type: 'text' },
        { key: 'toPlace',       label: '下車點',             type: 'text' },
        { key: 'routeDetail',   label: '詳細路線',           type: 'textarea', full: true },
        { key: 'platform',      label: '月台／車站／航廈／出口', type: 'text' },
        { key: 'transferInfo',  label: '轉乘資訊',           type: 'text' },
        { key: 'mapLink',       label: '地圖連結',           type: 'text' }
      ]
    },

    PACKING_CATEGORIES: ['衣物', '證件', '電子產品', '藥物', '其他'],

    PACKING_TEMPLATES: {
      my: {
        name: '我的行李',
        items: [
          { name: '護照／身分證',      category: '證件',     qty: 1 },
          { name: '電子機票／訂位代號', category: '證件',     qty: 1 },
          { name: '旅遊保險文件',      category: '證件',     qty: 1 },
          { name: '信用卡／現金',      category: '證件',     qty: 1 },
          { name: '上衣',              category: '衣物',     qty: 4 },
          { name: '下身',              category: '衣物',     qty: 3 },
          { name: '內衣褲／襪子',      category: '衣物',     qty: 5 },
          { name: '外套',              category: '衣物',     qty: 1 },
          { name: '睡衣',              category: '衣物',     qty: 1 },
          { name: '手機＋充電線',      category: '電子產品', qty: 1 },
          { name: '行動電源',          category: '電子產品', qty: 1 },
          { name: '轉接插頭',          category: '電子產品', qty: 1 },
          { name: '常備藥物',          category: '藥物',     qty: 1 }
        ]
      },
      shared: {
        name: '共用物品',
        items: [
          { name: '行李秤',       category: '其他', qty: 1 },
          { name: '萬用插座',     category: '電子產品', qty: 1 },
          { name: '相機／記憶卡', category: '電子產品', qty: 1 },
          { name: '雨傘',         category: '其他', qty: 1 },
          { name: '急救包',       category: '藥物', qty: 1 },
          { name: '洗衣袋',       category: '其他', qty: 2 }
        ]
      },
      preflight: {
        name: '出發前事項',
        items: [
          { name: '線上報到',         category: '證件',     qty: 1 },
          { name: '確認住宿入住時間', category: '證件',     qty: 1 },
          { name: '下載離線地圖',     category: '電子產品', qty: 1 },
          { name: '開通漫遊或買網卡', category: '電子產品', qty: 1 },
          { name: '家中電器檢查',     category: '其他',     qty: 1 }
        ]
      }
    },

    WEATHER_CODES: {
      0: { icon: '☀️', label: '晴朗' },
      1: { icon: '🌤️', label: '大致晴朗' },
      2: { icon: '⛅', label: '局部多雲' },
      3: { icon: '☁️', label: '陰天' },
      45: { icon: '🌫️', label: '有霧' },
      48: { icon: '🌫️', label: '霧淞' },
      51: { icon: '🌦️', label: '小毛毛雨' },
      53: { icon: '🌦️', label: '毛毛雨' },
      55: { icon: '🌦️', label: '濃毛毛雨' },
      61: { icon: '🌧️', label: '小雨' },
      63: { icon: '🌧️', label: '中雨' },
      65: { icon: '🌧️', label: '大雨' },
      71: { icon: '🌨️', label: '小雪' },
      73: { icon: '🌨️', label: '中雪' },
      75: { icon: '❄️', label: '大雪' },
      80: { icon: '🌦️', label: '陣雨' },
      81: { icon: '🌧️', label: '較強陣雨' },
      82: { icon: '⛈️', label: '強陣雨' },
      95: { icon: '⛈️', label: '雷雨' },
      96: { icon: '⛈️', label: '雷雨伴冰雹' },
      99: { icon: '⛈️', label: '強雷雨伴冰雹' }
    },

    DESTINATION_KB: [
      {
        keys: ['東京', 'tokyo'],
        name: '東京', lat: 35.6762, lon: 139.6503,
        climate: [
          [10, 1, 20], [11, 2, 22], [14, 5, 30], [19, 10, 35], [23, 15, 40],
          [26, 19, 50], [30, 23, 45], [31, 24, 40], [27, 21, 45], [22, 15, 35],
          [17, 9, 30], [12, 4, 20]
        ],
        spots: [
          { name: '淺草寺', type: 'attraction', cost: 0, note: '免費參觀；開放時間需核實', source: 'https://www.google.com/maps/search/?api=1&query=淺草寺' },
          { name: '東京晴空塔', type: 'attraction', cost: 3100, note: '展望台票價與預約需核實', source: 'https://www.google.com/maps/search/?api=1&query=東京晴空塔' },
          { name: '明治神宮', type: 'attraction', cost: 0, note: '免費參拜；開放時間需核實' },
          { name: '築地場外市場', type: 'food', cost: 2000, note: '營業時間與店家公休需核實' },
          { name: '一蘭拉麵', type: 'food', cost: 1200, note: '價格與排隊時間需核實' },
          { name: '銀座商圈', type: 'shopping', cost: 3000, note: '免稅與營業時間需核實' },
          { name: '新宿伊勢丹', type: 'shopping', cost: 4000, note: '營業時間需核實' }
        ],
        transportTips: ['購買 Suica／PASMO 交通卡', '機場到市區班次與票價需核實']
      },
      {
        keys: ['大阪', 'osaka'],
        name: '大阪', lat: 34.6937, lon: 135.5023,
        climate: [
          [10, 2, 20], [11, 3, 22], [14, 6, 30], [20, 11, 35], [24, 16, 40],
          [28, 20, 50], [32, 25, 45], [33, 26, 40], [29, 22, 45], [23, 16, 35],
          [18, 10, 30], [13, 5, 20]
        ],
        spots: [
          { name: '大阪城', type: 'attraction', cost: 1200, note: '天守閣票價需核實' },
          { name: '道頓堀', type: 'attraction', cost: 0, note: '自由參觀' },
          { name: '黑門市場', type: 'food', cost: 2000, note: '營業時間需核實' },
          { name: '心齋橋商店街', type: 'shopping', cost: 3000, note: '營業時間需核實' }
        ],
        transportTips: ['地鐵為主，留意末班車時間']
      },
      {
        keys: ['台北', 'taipei'],
        name: '台北', lat: 25.033, lon: 121.5654,
        climate: [
          [19, 13, 35], [20, 13, 40], [22, 15, 45], [26, 19, 50], [29, 22, 55],
          [32, 24, 60], [34, 26, 55], [33, 26, 55], [30, 24, 55], [26, 21, 45],
          [23, 17, 40], [20, 14, 35]
        ],
        spots: [
          { name: '台北 101', type: 'attraction', cost: 600, note: '觀景台票價需核實' },
          { name: '西門町', type: 'shopping', cost: 2000, note: '營業時間需核實' },
          { name: '士林夜市', type: 'food', cost: 800, note: '營業時間需核實' },
          { name: '象山步道', type: 'attraction', cost: 0, note: '自由參觀，注意防蚊' }
        ],
        transportTips: ['捷運悠遊卡']
      },
      {
        keys: ['首爾', 'seoul'],
        name: '首爾', lat: 37.5665, lon: 126.978,
        climate: [
          [-1, -8, 15], [2, -5, 18], [8, 0, 25], [15, 6, 30], [21, 12, 35],
          [25, 17, 45], [27, 21, 55], [28, 21, 50], [24, 16, 40], [18, 9, 28],
          [10, 2, 22], [2, -5, 18]
        ],
        spots: [
          { name: '景福宮', type: 'attraction', cost: 3000, note: '門票與休館日需核實' },
          { name: '廣藏市場', type: 'food', cost: 1500, note: '營業時間需核實' },
          { name: '明洞', type: 'shopping', cost: 4000, note: '營業時間需核實' }
        ],
        transportTips: ['T-money 卡']
      }
    ],

    MOODS: ['😄 開心', '😌 放鬆', '🤩 興奮', '😋 滿足', '😴 疲倦', '🌧️ 掃興', '😐 一般']
  };
})();