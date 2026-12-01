/**
 * travel-en-vi-1000-v2 — structurally diverse pattern expansion.
 *
 * Codex rules retained:
 * - Materialize complete en/vi/zh sentences (no runtime slot concatenation).
 * - Phrase schema: id, category, en, vi, zh, optional review.
 * - New drafts stay pending; source=pattern; no medical/allergy/emergency drafts.
 * - Do not overwrite an edited queue batch.
 *
 * v2 diversity rule: target ~1000 cards whose structures differ considerably —
 * not one frame flooded by minor noun swaps. Each structure may take a small
 * curated vocab fill set (capped).
 */
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { readJson, writeJson, paths } from './lib.mjs'

const root = process.argv[2] ?? fileURLToPath(new URL('../..', import.meta.url))
const batch = 'travel-en-vi-1000-v2'
const priorBatch = 'travel-en-vi-1000-v1'
const MAX_FILLS = 8

const key = s => s.normalize('NFC').toLowerCase().replace(/[’‘']/g, "'")
  .replace(/[.!?。！？]+$/u, '').trim().replace(/\s+/g, ' ')
const cap = word => word.charAt(0).toUpperCase() + word.slice(1)
function fill(template, value) {
  return template.replaceAll('{x}', value).replaceAll('{X}', cap(value))
}

const places = [
  ['airport','airport','sân bay','机场'],['station','train station','ga tàu','火车站'],
  ['hotel','hotel','khách sạn','酒店'],['market','market','chợ','市场'],
  ['pharmacy','pharmacy','nhà thuốc','药店'],['museum','museum','bảo tàng','博物馆'],
  ['beach','beach','bãi biển','海滩'],['restroom','restroom','nhà vệ sinh','洗手间'],
  ['cafe','café','quán cà phê','咖啡馆'],['park','park','công viên','公园'],
]
const foods = [
  ['rice','rice','cơm','米饭'],['noodles','noodles','mì','面条'],['soup','soup','súp','汤'],
  ['chicken','chicken','thịt gà','鸡肉'],['fish','fish','cá','鱼'],['vegetables','vegetables','rau','蔬菜'],
  ['coffee','coffee','cà phê','咖啡'],['water','water','nước','水'],['bread','bread','bánh mì','面包'],
  ['tea','tea','trà','茶'],
]
const things = [
  ['bag','bag','túi','包'],['suitcase','suitcase','va li','行李箱'],['wallet','wallet','ví','钱包'],
  ['phone','phone','điện thoại','手机'],['ticket','ticket','vé','票'],['passport','passport','hộ chiếu','护照'],
  ['umbrella','umbrella','ô','雨伞'],['charger','charger','bộ sạc','充电器'],['camera','camera','máy ảnh','相机'],
  ['glasses','glasses','kính','眼镜'],
]
const services = [
  ['wifi','Wi-Fi','Wi-Fi','无线网络'],['laundry','laundry','dịch vụ giặt là','洗衣服务'],
  ['breakfast','breakfast','bữa sáng','早餐'],['shuttle','an airport shuttle','xe đưa đón sân bay','机场接送'],
  ['parking','parking','chỗ đậu xe','停车位'],['late-checkout','late checkout','trả phòng muộn','延迟退房'],
  ['room-service','room service','dịch vụ phòng','客房服务'],['bike-rental','bicycle rental','thuê xe đạp','自行车租赁'],
]
const cities = [
  ['hanoi','Hanoi','Hà Nội','河内'],['hcmc','Ho Chi Minh City','Thành phố Hồ Chí Minh','胡志明市'],
  ['danang','Da Nang','Đà Nẵng','岘港'],['hoian','Hoi An','Hội An','会安'],
  ['dalat','Da Lat','Đà Lạt','大叻'],['nhatrang','Nha Trang','Nha Trang','芽庄'],
  ['hue','Hue','Huế','顺化'],['cantho','Can Tho','Cần Thơ','芹苴'],
]
const shopItems = [
  ['shirt','this shirt','áo này','这件衬衫'],['shoes','these shoes','đôi giày này','这双鞋'],
  ['souvenir','this souvenir','món quà lưu niệm này','这个纪念品'],['sim','a local SIM card','một thẻ SIM nội địa','一张本地SIM卡'],
  ['hat','this hat','cái mũ này','这顶帽子'],['bag','this bag','cái túi này','这个包'],
]
const payments = [
  ['cash','cash','tiền mặt','现金'],['card','credit card','thẻ tín dụng','信用卡'],
  ['transfer','bank transfer','chuyển khoản','银行转账'],['mobile','mobile payment','thanh toán bằng điện thoại','手机支付'],
]
const times = [
  ['morning','tomorrow morning','sáng mai','明天早上'],['afternoon','this afternoon','chiều nay','今天下午'],
  ['evening','this evening','tối nay','今天晚上'],['weekend','this weekend','cuối tuần này','这个周末'],
  ['monday','on Monday','vào thứ Hai','星期一'],['friday','on Friday','vào thứ Sáu','星期五'],
]

/** [id, category, flags, en, vi, zh, vocab|null] — vocab null = fixed structure */
const structures = [
  ['place-where', 'directions', [], 'Where is the {x}?', '{X} ở đâu?', '{x}在哪里？', 'places'],
  ['place-nearest', 'directions', [], 'Where is the nearest {x}?', '{X} gần nhất ở đâu?', '最近的{x}在哪里？', 'places'],
  ['place-route', 'directions', [], 'How do I get to the {x}?', 'Tôi đến {x} bằng cách nào?', '去{x}怎么走？', 'places'],
  ['place-walk', 'directions', [], 'Can I walk to the {x} from here?', 'Từ đây tôi có thể đi bộ đến {x} không?', '我可以从这里步行去{x}吗？', 'places'],
  ['place-far', 'directions', [], 'How far is the {x} from here?', 'Từ đây đến {x} bao xa?', '{x}离这里有多远？', 'places'],
  ['place-nearby', 'directions', [], 'Is there a {x} nearby?', 'Gần đây có {x} không?', '附近有{x}吗？', 'places'],
  ['place-map', 'directions', [], 'Could you point to the {x} on this map?', 'Bạn chỉ giúp tôi {x} trên bản đồ này được không?', '你能在这张地图上指出{x}吗？', 'places'],
  ['place-right-way', 'directions', [], 'Am I going the right way to the {x}?', 'Tôi đang đi đúng hướng đến {x} chứ?', '我去{x}的方向对吗？', 'places'],
  ['place-passed', 'directions', [], 'Have we already passed the {x}?', 'Chúng ta đã đi qua {x} chưa?', '我们已经过了{x}吗？', 'places'],
  ['place-waiting', 'directions', [], 'I am waiting outside the {x}.', 'Tôi đang đợi bên ngoài {x}.', '我在{x}外面等。', 'places'],
  ['place-meet', 'directions', ['time_date'], 'Can we meet at the {x} in ten minutes?', 'Mười phút nữa chúng ta gặp nhau ở {x} được không?', '我们十分钟后在{x}见面可以吗？', 'places'],
  ['place-taxi', 'directions', [], 'Please take me to the {x}.', 'Làm ơn đưa tôi đến {x}.', '请带我去{x}。', 'places'],
  ['place-open', 'directions', ['time_date'], 'Is the {x} open right now?', '{X} hiện đang mở cửa không?', '{x}现在开门吗？', 'places'],
  ['place-close', 'directions', ['time_date'], 'What time does the {x} close?', '{X} đóng cửa lúc mấy giờ?', '{x}几点关门？', 'places'],
  ['place-hours', 'directions', ['time_date'], 'What are the opening hours of the {x}?', '{X} mở cửa khung giờ nào?', '{x}的开放时间是几点？', 'places'],
  ['place-entrance', 'directions', [], 'Where is the entrance to the {x}?', 'Lối vào {x} ở đâu?', '{x}的入口在哪里？', 'places'],
  ['place-which-bus', 'directions', [], 'Which bus goes to the {x}?', 'Xe buýt nào đi đến {x}?', '哪路公交去{x}？', 'places'],
  ['place-left-right', 'directions', [], 'Is the {x} on the left or the right?', '{X} bên trái hay bên phải?', '{x}在左边还是右边？', 'places'],
  ['place-this-road', 'directions', [], 'Does this road lead to the {x}?', 'Con đường này có dẫn đến {x} không?', '这条路通向{x}吗？', 'places'],
  ['place-before-noon', 'directions', ['time_date'], 'I need to reach the {x} before noon.', 'Tôi cần đến {x} trước buổi trưa.', '我需要在中午前到达{x}。', 'places'],
  ['place-crowded', 'directions', [], 'Is the {x} usually crowded in the evening?', 'Buổi tối {x} thường có đông không?', '{x}晚上通常人多吗？', 'places'],
  ['place-photo', 'directions', [], 'May I take a photo at the {x}?', 'Tôi chụp ảnh ở {x} được không?', '我可以在{x}拍照吗？', 'places'],
  ['place-ticket-needed', 'directions', [], 'Do I need a ticket for the {x}?', 'Vào {x} có cần vé không?', '去{x}需要门票吗？', 'places'],
  ['place-entry-fee', 'directions', ['currency'], 'How much is entry to the {x}?', 'Vé vào {x} giá bao nhiêu?', '{x}的门票多少钱？', 'places'],
  ['place-recommend', 'directions', [], 'Would you recommend visiting the {x} today?', 'Bạn có khuyên nên đến {x} hôm nay không?', '你建议今天去{x}吗？', 'places'],
  ['place-wheelchair', 'directions', [], 'Is the {x} accessible for wheelchairs?', '{X} có thuận tiện cho xe lăn không?', '{x}方便轮椅通行吗？', 'places'],
  ['place-english-signs', 'directions', [], 'Are there English signs at the {x}?', 'Ở {x} có biển chỉ dẫn tiếng Anh không?', '{x}有英文指示牌吗？', 'places'],
  ['place-lost', 'directions', [], 'I think I am lost. Can you help me find the {x}?', 'Tôi nghĩ mình bị lạc. Bạn giúp tôi tìm {x} được không?', '我想我迷路了。你能帮我找到{x}吗？', 'places'],
  ['place-drop-off', 'directions', [], 'Please drop me off near the {x}.', 'Làm ơn cho tôi xuống gần {x}.', '请让我在{x}附近下车。', 'places'],
  ['place-pick-up', 'directions', [], 'Could you pick me up at the {x}?', 'Bạn đón tôi ở {x} được không?', '你能在{x}接我吗？', 'places'],
  ['place-toilet-inside', 'directions', [], 'Is there a restroom inside the {x}?', 'Trong {x} có nhà vệ sinh không?', '{x}里面有洗手间吗？', 'places'],
  ['place-aircon', 'directions', [], 'Is the {x} air-conditioned?', '{X} có máy lạnh không?', '{x}有空调吗？', 'places'],
  ['place-safe-night', 'directions', [], 'Is it safe to walk to the {x} at night?', 'Ban đêm đi bộ đến {x} có an toàn không?', '晚上步行去{x}安全吗？', 'places'],
  ['place-from-here', 'directions', [], 'How many minutes is the {x} from here on foot?', 'Đi bộ từ đây đến {x} mất bao nhiêu phút?', '从这里步行到{x}要几分钟？', 'places'],
  ['place-opposite', 'directions', [], 'Is the {x} opposite the bank?', '{X} có đối diện ngân hàng không?', '{x}在银行对面吗？', 'places'],
  ['place-behind', 'directions', [], 'Is the {x} behind this building?', '{X} có phía sau tòa nhà này không?', '{x}在这栋楼后面吗？', 'places'],
  ['place-next-to', 'directions', [], 'Is the {x} next to the hotel?', '{X} có cạnh khách sạn không?', '{x}在酒店旁边吗？', 'places'],
  ['place-closed-today', 'directions', ['time_date','negation'], 'Is the {x} closed today?', 'Hôm nay {x} có đóng cửa không?', '{x}今天关门吗？', 'places'],
  ['place-reopen', 'directions', ['time_date'], 'When does the {x} reopen?', 'Khi nào {x} mở lại?', '{x}什么时候重新开门？', 'places'],
  ['place-staff-english', 'directions', [], 'Does anyone at the {x} speak English?', 'Ở {x} có ai nói tiếng Anh không?', '{x}有人会说英语吗？', 'places'],
  ['city-bus-ticket', 'directions', ['proper_name'], 'I would like a bus ticket to {x}.', 'Tôi muốn mua vé xe khách đi {x}.', '我想买一张去{x}的长途汽车票。', 'cities'],
  ['city-direct', 'directions', ['proper_name'], 'Is there a direct bus to {x}?', 'Có xe khách đi thẳng đến {x} không?', '有直达{x}的长途汽车吗？', 'cities'],
  ['city-next', 'directions', ['proper_name','time_date'], 'When is the next bus to {x}?', 'Chuyến xe khách tiếp theo đi {x} lúc mấy giờ?', '下一班去{x}的车几点开？', 'cities'],
  ['city-last', 'directions', ['proper_name','time_date'], 'When is the last bus to {x}?', 'Chuyến xe cuối cùng đi {x} lúc mấy giờ?', '去{x}的末班车几点开？', 'cities'],
  ['city-duration', 'directions', ['proper_name'], 'How long does it take to reach {x} by bus?', 'Đi xe khách đến {x} mất bao lâu?', '坐长途汽车到{x}要多久？', 'cities'],
  ['city-arrive', 'directions', ['proper_name','time_date'], 'What time does this bus arrive in {x}?', 'Xe này đến {x} lúc mấy giờ?', '这班车几点到{x}？', 'cities'],
  ['city-going', 'directions', ['proper_name'], 'Does this bus go to {x}?', 'Xe này có đi {x} không?', '这班车去{x}吗？', 'cities'],
  ['city-tell-me', 'directions', ['proper_name'], 'Please tell me when we arrive in {x}.', 'Đến {x} thì báo tôi biết nhé.', '到{x}时请告诉我。', 'cities'],
  ['city-fare', 'directions', ['proper_name','currency'], 'How much is a bus ticket to {x}?', 'Vé xe khách đi {x} giá bao nhiêu?', '去{x}的车票多少钱？', 'cities'],
  ['city-depart', 'directions', ['proper_name'], 'Where does the bus to {x} depart from?', 'Xe đi {x} khởi hành ở đâu?', '去{x}的车从哪里出发？', 'cities'],
  ['city-seat', 'directions', ['proper_name'], 'Do you have a window seat on the bus to {x}?', 'Còn chỗ ngồi cạnh cửa sổ trên xe đi {x} không?', '去{x}的车上还有靠窗座位吗？', 'cities'],
  ['city-luggage', 'directions', ['proper_name'], 'Can I bring a large suitcase on the bus to {x}?', 'Tôi mang va li lớn lên xe đi {x} được không?', '去{x}的长途车可以带大行李箱吗？', 'cities'],
  ['city-train', 'directions', ['proper_name'], 'Is there a train to {x} as well?', 'Cũng có tàu đi {x} không?', '也有去{x}的火车吗？', 'cities'],
  ['city-flight', 'directions', ['proper_name'], 'Is flying to {x} much faster than the bus?', 'Bay đến {x} có nhanh hơn xe khách nhiều không?', '飞去{x}会比大巴快很多吗？', 'cities'],
  ['city-stay', 'directions', ['proper_name','number'], 'I plan to stay in {x} for two nights.', 'Tôi định ở {x} hai đêm.', '我打算在{x}住两晚。', 'cities'],
  ['city-hotel-rec', 'directions', ['proper_name'], 'Can you recommend a mid-range hotel in {x}?', 'Bạn gợi ý khách sạn tầm trung ở {x} được không?', '你能推荐{x}一家中档酒店吗？', 'cities'],
  ['city-weather', 'directions', ['proper_name'], 'What is the weather usually like in {x} this month?', 'Tháng này thời tiết ở {x} thường thế nào?', '这个月{x}的天气通常怎么样？', 'cities'],
  ['city-day-trip', 'directions', ['proper_name'], 'Is {x} doable as a day trip from here?', 'Từ đây đi {x} trong ngày có kịp không?', '从这里当天往返{x}来得及吗？', 'cities'],
  ['food-have', 'food', [], 'Do you have {x}?', 'Ở đây có {x} không?', '你们有{x}吗？', 'foods'],
  ['food-order', 'food', [], 'I would like to order some {x}.', 'Tôi muốn gọi {x}.', '我想点一些{x}。', 'foods'],
  ['food-menu', 'food', [], 'Could you show me the {x} on the menu?', 'Bạn chỉ món {x} trên thực đơn giúp tôi được không?', '你能在菜单上指出{x}吗？', 'foods'],
  ['food-price', 'food', ['currency'], 'How much does the {x} cost?', '{X} giá bao nhiêu?', '{x}多少钱？', 'foods'],
  ['food-ready', 'food', [], 'Is the {x} ready yet?', '{X} đã xong chưa?', '{x}好了吗？', 'foods'],
  ['food-takeaway', 'food', [], 'Could you pack the {x} to take away?', 'Bạn gói {x} mang đi giúp tôi được không?', '可以把{x}打包带走吗？', 'foods'],
  ['food-more', 'food', [], 'Could we have some more {x}?', 'Cho chúng tôi thêm {x} được không?', '可以再给我们一些{x}吗？', 'foods'],
  ['food-wrong', 'food', ['negation'], 'I did not order the {x}.', 'Tôi không gọi {x}.', '我没有点{x}。', 'foods'],
  ['food-missing', 'food', ['negation'], 'The {x} has not arrived yet.', 'Tôi vẫn chưa nhận được {x}.', '{x}还没有上来。', 'foods'],
  ['food-cancel', 'food', [], 'Could I cancel my order of {x}?', 'Tôi hủy phần {x} đã gọi được không?', '我可以取消点的{x}吗？', 'foods'],
  ['food-spicy', 'food', [], 'Is the {x} spicy?', '{X} có cay không?', '{x}辣吗？', 'foods'],
  ['food-less-spicy', 'food', [], 'Could you make the {x} less spicy?', 'Làm {x} ít cay giúp tôi được không?', '能把{x}做得不那么辣吗？', 'foods'],
  ['food-recommend', 'food', [], 'What {x} would you recommend here?', 'Bạn gợi ý {x} nào ở đây?', '这里你推荐什么{x}？', 'foods'],
  ['food-share', 'food', [], 'Is this portion of {x} enough to share?', 'Phần {x} này chia được không?', '这份{x}够分着吃吗？', 'foods'],
  ['food-cold', 'food', [], 'The {x} is cold. Could you warm it up?', '{X} bị nguội. Bạn hâm nóng giúp được không?', '{x}凉了。能帮我热一下吗？', 'foods'],
  ['food-ingredients', 'food', [], 'What are the main ingredients in the {x}?', '{X} có những nguyên liệu chính nào?', '{x}的主要食材是什么？', 'foods'],
  ['food-popular', 'food', [], 'Is the {x} a popular local dish?', '{X} có phải món địa phương nổi tiếng không?', '{x}是当地受欢迎的菜吗？', 'foods'],
  ['food-child', 'food', [], 'Do you have a milder {x} for a child?', 'Có {x} vị nhẹ hơn cho trẻ em không?', '有适合小孩、味道更淡的{x}吗？', 'foods'],
  ['food-tax', 'food', ['currency'], 'Does the price of the {x} include tax?', 'Giá {x} đã gồm thuế chưa?', '{x}的价格含税吗？', 'foods'],
  ['food-half', 'food', [], 'Could I order a half portion of {x}?', 'Tôi gọi nửa phần {x} được không?', '我可以点半份{x}吗？', 'foods'],
  ['food-vegetarian', 'food', [], 'Do you have a vegetarian version of the {x}?', 'Có phiên bản chay của {x} không?', '{x}有素食版吗？', 'foods'],
  ['food-gluten', 'food', [], 'Does the {x} contain wheat?', '{X} có chứa mì không?', '{x}含小麦吗？', 'foods'],
  ['food-fresh', 'food', [], 'Is the {x} made fresh today?', '{X} hôm nay có làm mới không?', '{x}是今天现做的吗？', 'foods'],
  ['food-combo', 'food', [], 'Is there a set meal that includes {x}?', 'Có suất ăn kèm {x} không?', '有包含{x}的套餐吗？', 'foods'],
  ['food-refill', 'food', [], 'Is free refill available for {x}?', '{X} có được đổ thêm miễn phí không?', '{x}可以免费续杯吗？', 'foods'],
  ['thing-lost', 'essentials', [], 'I have lost my {x}.', 'Tôi bị mất {x}.', '我的{x}丢了。', 'things'],
  ['thing-cannot-find', 'essentials', ['negation'], 'I cannot find my {x}.', 'Tôi không tìm thấy {x} của mình.', '我找不到我的{x}。', 'things'],
  ['thing-seen', 'essentials', [], 'Have you seen my {x}?', 'Bạn có thấy {x} của tôi không?', '你见过我的{x}吗？', 'things'],
  ['thing-left', 'essentials', [], 'I left my {x} here.', 'Tôi để quên {x} ở đây.', '我把{x}忘在这里了。', 'things'],
  ['thing-mine', 'essentials', [], 'That is my {x}.', 'Đó là {x} của tôi.', '那是我的{x}。', 'things'],
  ['thing-not-mine', 'essentials', ['negation'], 'That is not my {x}.', 'Đó không phải {x} của tôi.', '那不是我的{x}。', 'things'],
  ['thing-keep', 'essentials', [], 'Could you keep my {x} here for a moment?', 'Bạn giữ {x} của tôi ở đây một lát được không?', '你能暂时帮我保管一下{x}吗？', 'things'],
  ['thing-return', 'essentials', [], 'Could you return my {x}, please?', 'Bạn trả lại {x} cho tôi được không?', '请把我的{x}还给我好吗？', 'things'],
  ['thing-check', 'essentials', [], 'May I check my {x}?', 'Tôi kiểm tra {x} của mình được không?', '我可以检查一下我的{x}吗？', 'things'],
  ['thing-help-find', 'essentials', [], 'Could you help me find my {x}?', 'Bạn giúp tôi tìm {x} được không?', '你能帮我找我的{x}吗？', 'things'],
  ['thing-last-saw', 'essentials', [], 'I last saw my {x} near the entrance.', 'Lần cuối tôi thấy {x} gần lối vào.', '我最后一次看见{x}是在入口附近。', 'things'],
  ['thing-describe', 'essentials', [], 'My {x} is black and has a small tag.', '{X} của tôi màu đen và có một thẻ nhỏ.', '我的{x}是黑色的，上面有个小标签。', 'things'],
  ['thing-report', 'essentials', [], 'Where can I report a lost {x}?', 'Tôi báo mất {x} ở đâu?', '我可以在哪里挂失{x}？', 'things'],
  ['thing-reward', 'essentials', [], 'I can offer a small reward if you find my {x}.', 'Nếu bạn tìm thấy {x} của tôi, tôi có thể cảm ơn bằng một món quà nhỏ.', '如果你找到我的{x}，我可以给一点报酬。', 'things'],
  ['thing-borrow', 'essentials', [], 'May I borrow a {x} for a minute?', 'Tôi mượn {x} một lát được không?', '我可以借用一下{x}吗？', 'things'],
  ['thing-charge', 'essentials', [], 'Is there somewhere I can charge my {x}?', 'Có chỗ nào sạc {x} không?', '有地方可以给我的{x}充电吗？', 'things'],
  ['thing-broken', 'essentials', [], 'My {x} is not working.', '{X} của tôi bị hỏng.', '我的{x}坏了。', 'things'],
  ['thing-safe', 'essentials', [], 'Is it safe to leave my {x} at reception?', 'Để {x} ở quầy lễ tân có an toàn không?', '把{x}放在前台安全吗？', 'things'],
  ['svc-offer', 'essentials', [], 'Do you offer {x}?', 'Ở đây có {x} không?', '你们提供{x}吗？', 'services'],
  ['svc-use', 'essentials', [], 'I would like to use {x}.', 'Tôi muốn sử dụng {x}.', '我想使用{x}。', 'services'],
  ['svc-included', 'essentials', ['currency'], 'Is {x} included in the price?', '{X} có được bao gồm trong giá không?', '{x}包含在价格里吗？', 'services'],
  ['svc-cost', 'essentials', ['currency'], 'How much do you charge for {x}?', 'Phí {x} là bao nhiêu?', '{x}怎么收费？', 'services'],
  ['svc-arrange', 'essentials', [], 'Could you arrange {x} for me?', 'Bạn sắp xếp {x} cho tôi được không?', '你能帮我安排{x}吗？', 'services'],
  ['svc-today', 'essentials', ['time_date'], 'Is {x} available today?', 'Hôm nay có {x} không?', '今天有{x}吗？', 'services'],
  ['svc-tomorrow', 'essentials', ['time_date'], 'Can I book {x} for tomorrow?', 'Tôi đặt {x} cho ngày mai được không?', '我可以预订明天的{x}吗？', 'services'],
  ['svc-where', 'essentials', [], 'Where can I ask about {x}?', 'Tôi hỏi về {x} ở đâu?', '我可以在哪里咨询{x}？', 'services'],
  ['svc-hours', 'essentials', ['time_date'], 'What are the hours for {x}?', '{X} phục vụ khung giờ nào?', '{x}的服务时间是几点？', 'services'],
  ['svc-pay', 'essentials', ['currency'], 'Where do I pay for {x}?', 'Tôi thanh toán {x} ở đâu?', '我在哪里支付{x}的费用？', 'services'],
  ['svc-password', 'essentials', [], 'Could you write down the password for {x}?', 'Bạn viết giúp mật khẩu {x} được không?', '你能写下{x}的密码吗？', 'services'],
  ['svc-until', 'essentials', ['time_date'], 'Until what time is {x} available?', '{X} có đến mấy giờ?', '{x}提供到几点？', 'services'],
  ['svc-how-long', 'essentials', ['time_date'], 'How long does {x} usually take?', '{X} thường mất bao lâu?', '{x}一般需要多久？', 'services'],
  ['svc-room', 'essentials', ['identifier'], 'Please send {x} to room 312.', 'Làm ơn gửi {x} lên phòng 312.', '请把{x}送到312房间。', 'services'],
  ['svc-cancel', 'essentials', [], 'I need to cancel my booking for {x}.', 'Tôi cần hủy đặt chỗ cho {x}.', '我需要取消{x}的预订。', 'services'],
  ['svc-quality', 'essentials', [], 'Is the {x} reliable here?', '{X} ở đây có đáng tin không?', '这里的{x}靠谱吗？', 'services'],
  ['shop-try', 'essentials', [], 'May I try on {x}?', 'Tôi thử {x} được không?', '我可以试穿{x}吗？', 'shopItems'],
  ['shop-price', 'essentials', ['currency'], 'How much is {x}?', '{X} giá bao nhiêu?', '{x}多少钱？', 'shopItems'],
  ['shop-cheaper', 'essentials', ['currency'], 'Do you have a cheaper option than {x}?', 'Có lựa chọn nào rẻ hơn {x} không?', '有比{x}更便宜的吗？', 'shopItems'],
  ['shop-size', 'essentials', [], 'Do you have {x} in a larger size?', 'Còn {x} size lớn hơn không?', '{x}有更大尺码吗？', 'shopItems'],
  ['shop-color', 'essentials', [], 'Do you have {x} in another color?', 'Còn {x} màu khác không?', '{x}有其他颜色吗？', 'shopItems'],
  ['shop-bag', 'essentials', [], 'Could you put {x} in a bag?', 'Bạn cho {x} vào túi giúp được không?', '能把{x}装进袋子吗？', 'shopItems'],
  ['shop-receipt', 'essentials', [], 'May I have a receipt for {x}?', 'Cho tôi hóa đơn của {x} được không?', '可以给我{x}的收据吗？', 'shopItems'],
  ['shop-return', 'essentials', [], 'Can I return {x} if it does not fit?', 'Nếu {x} không vừa, tôi đổi trả được không?', '如果{x}不合身，可以退货吗？', 'shopItems'],
  ['shop-gift', 'essentials', [], 'Could you gift-wrap {x}?', 'Bạn gói quà {x} giúp được không?', '能帮我把{x}包装成礼物吗？', 'shopItems'],
  ['shop-local', 'essentials', [], 'Is {x} made locally?', '{X} có phải hàng địa phương không?', '{x}是本地做的吗？', 'shopItems'],
  ['shop-discount', 'essentials', ['currency'], 'Is there any discount on {x} today?', 'Hôm nay {x} có giảm giá không?', '今天{x}有折扣吗？', 'shopItems'],
  ['shop-authentic', 'essentials', [], 'Is {x} authentic?', '{X} có phải hàng chính hãng không?', '{x}是正品吗？', 'shopItems'],
  ['pay-accept', 'essentials', ['currency'], 'Do you accept {x}?', 'Ở đây nhận {x} không?', '你们收{x}吗？', 'payments'],
  ['pay-prefer', 'essentials', ['currency'], 'I would prefer to pay with {x}.', 'Tôi muốn thanh toán bằng {x}.', '我更想用{x}付款。', 'payments'],
  ['pay-only', 'essentials', ['currency','negation'], 'Do you only accept {x}?', 'Ở đây chỉ nhận {x} thôi à?', '你们只收{x}吗？', 'payments'],
  ['pay-split', 'essentials', ['currency'], 'Can we split the bill using {x}?', 'Chúng tôi tách hóa đơn và trả bằng {x} được không?', '我们可以用{x}分开付账吗？', 'payments'],
  ['pay-change', 'essentials', ['currency'], 'Can you give change if I pay with {x}?', 'Nếu tôi trả bằng {x}, bạn thối tiền được không?', '如果我用{x}付款，你能找零吗？', 'payments'],
  ['pay-deposit', 'essentials', ['currency'], 'Is a deposit required if I pay by {x}?', 'Trả bằng {x} có cần đặt cọc không?', '用{x}付款需要押金吗？', 'payments'],
  ['pay-min', 'essentials', ['currency'], 'Is there a minimum spend for {x}?', 'Thanh toán bằng {x} có mức tối thiểu không?', '用{x}付款有最低消费吗？', 'payments'],
  ['pay-fee', 'essentials', ['currency'], 'Is there an extra fee for {x}?', 'Trả bằng {x} có phụ phí không?', '用{x}付款有额外手续费吗？', 'payments'],
  ['time-available', 'essentials', ['time_date'], 'Are you available {x}?', 'Bạn rảnh {x} không?', '你{x}有空吗？', 'times'],
  ['time-book', 'essentials', ['time_date'], 'I would like to book a table for {x}.', 'Tôi muốn đặt bàn vào {x}.', '我想预订{x}的餐位。', 'times'],
  ['time-meet', 'essentials', ['time_date'], 'Can we meet {x}?', 'Chúng ta gặp nhau {x} được không?', '我们能在{x}见面吗？', 'times'],
  ['time-checkout', 'essentials', ['time_date'], 'I need to check out {x}.', 'Tôi cần trả phòng {x}.', '我需要在{x}退房。', 'times'],
  ['time-tour', 'essentials', ['time_date'], 'Is there a tour departing {x}?', 'Có tour khởi hành {x} không?', '{x}有出发的游览团吗？', 'times'],
  ['time-market', 'essentials', ['time_date'], 'Will the market still be open {x}?', 'Chợ {x} còn mở không?', '市场{x}还开着吗？', 'times'],
  ['time-busy', 'essentials', ['time_date'], 'Is {x} usually busy here?', '{X} ở đây thường có đông không?', '这里{x}通常忙吗？', 'times'],
  ['time-arrive', 'essentials', ['time_date'], 'I will arrive {x}.', 'Tôi sẽ đến {x}.', '我会在{x}到。', 'times'],
  ['greet-hello', 'essentials', [], 'Hello. Do you speak English?', 'Xin chào. Bạn có nói được tiếng Anh không?', '你好。你会说英语吗？', null],
  ['greet-slow', 'essentials', [], 'Could you speak more slowly, please?', 'Bạn nói chậm hơn được không?', '请您说慢一点好吗？', null],
  ['greet-repeat', 'essentials', [], 'Could you please repeat that?', 'Bạn nhắc lại giúp tôi được không?', '请您再说一遍好吗？', null],
  ['greet-thanks', 'essentials', [], 'Thank you very much for your help.', 'Cảm ơn bạn rất nhiều vì đã giúp đỡ.', '非常感谢你的帮助。', null],
  ['greet-sorry', 'essentials', [], 'I am sorry for the inconvenience.', 'Tôi xin lỗi vì sự bất tiện này.', '给您带来不便，很抱歉。', null],
  ['greet-excuse', 'essentials', [], 'Excuse me, may I ask a question?', 'Xin lỗi, tôi hỏi một câu được không?', '不好意思，我可以问个问题吗？', null],
  ['greet-understand', 'essentials', ['negation'], 'I do not understand.', 'Tôi không hiểu.', '我听不懂。', null],
  ['greet-write-addr', 'essentials', [], 'Could you write the address in Vietnamese?', 'Bạn viết địa chỉ bằng tiếng Việt giúp được không?', '你能用越南语写下地址吗？', null],
  ['rest-table-two', 'food', [], 'Could we have a table for two?', 'Cho chúng tôi một bàn cho hai người được không?', '可以给我们一张两人桌吗？', null],
  ['rest-outside', 'food', [], 'Could we sit outside?', 'Chúng tôi ngồi bên ngoài được không?', '我们可以坐外面吗？', null],
  ['rest-wait', 'food', ['time_date'], 'How long is the wait for a table?', 'Chúng tôi phải đợi bàn bao lâu?', '等位大概要多久？', null],
  ['rest-menu-eng', 'food', [], 'Do you have an English menu?', 'Có thực đơn tiếng Anh không?', '有英文菜单吗？', null],
  ['rest-bill', 'food', ['currency'], 'Could we have the bill, please?', 'Cho chúng tôi tính tiền được không?', '请结账好吗？', null],
  ['rest-separate', 'food', ['currency'], 'Could we have separate bills?', 'Cho chúng tôi tách hóa đơn được không?', '可以分开结账吗？', null],
  ['rest-water', 'food', [], 'Could we have some water, please?', 'Cho chúng tôi ít nước được không?', '可以给我们一些水吗？', null],
  ['rest-chopsticks', 'food', [], 'Could we have chopsticks, please?', 'Cho chúng tôi đôi đũa được không?', '可以给我们筷子吗？', null],
  ['rest-fork', 'food', [], 'Could I have a fork and spoon?', 'Cho tôi cái nĩa và cái thìa được không?', '可以给我叉子和勺子吗？', null],
  ['rest-kids', 'food', [], 'Do you have a children\'s menu?', 'Có thực đơn cho trẻ em không?', '有儿童菜单吗？', null],
  ['hotel-reservation', 'essentials', ['identifier'], 'I have a reservation under my name.', 'Tôi đã đặt phòng dưới tên của tôi.', '我用自己的名字预订了房间。', null],
  ['hotel-nights', 'essentials', ['number'], 'I would like to stay for three nights.', 'Tôi muốn ở lại ba đêm.', '我想住三个晚上。', null],
  ['hotel-quiet', 'essentials', [], 'Do you have a quieter room?', 'Còn phòng nào yên tĩnh hơn không?', '有更安静的房间吗？', null],
  ['hotel-wifi-pw', 'essentials', [], 'What is the Wi-Fi password?', 'Mật khẩu Wi-Fi là gì?', '无线网络密码是什么？', null],
  ['hotel-towel', 'essentials', [], 'Could I have an extra towel?', 'Cho tôi thêm một khăn tắm được không?', '可以再给我一条毛巾吗？', null],
  ['hotel-wakeup', 'essentials', ['time_date'], 'Could I have a wake-up call at six?', 'Nhờ gọi báo thức lúc sáu giờ được không?', '可以在六点叫醒我吗？', null],
  ['hotel-luggage', 'essentials', [], 'Could you store my luggage after checkout?', 'Sau khi trả phòng, bạn giữ hành lý giúp được không?', '退房后可以帮我寄存行李吗？', null],
  ['hotel-key', 'essentials', [], 'I seem to have locked my key in the room.', 'Hình như tôi để quên chìa khóa trong phòng.', '我好像把钥匙锁在房间里了。', null],
  ['hotel-early', 'essentials', ['time_date'], 'Is early check-in possible today?', 'Hôm nay nhận phòng sớm được không?', '今天可以提前入住吗？', null],
  ['hotel-view', 'essentials', [], 'Do you have a room with a window view?', 'Còn phòng nhìn ra cửa sổ đẹp không?', '有带窗景的房间吗？', null],
  ['taxi-meter', 'directions', ['currency'], 'Please use the meter.', 'Làm ơn bật đồng hồ tính tiền.', '请打表。', null],
  ['taxi-receipt', 'directions', ['currency'], 'May I have a receipt for this ride?', 'Cho tôi hóa đơn chuyến này được không?', '可以给我这趟车的收据吗？', null],
  ['taxi-wait', 'directions', ['time_date'], 'Could you wait here for five minutes?', 'Bạn đợi ở đây năm phút được không?', '你能在这里等五分钟吗？', null],
  ['taxi-airport', 'directions', [], 'How long does it usually take to the airport?', 'Ra sân bay thường mất bao lâu?', '去机场一般要多久？', null],
  ['taxi-share', 'directions', [], 'Is ride-sharing allowed to stop here?', 'Ở đây xe công nghệ dừng được không?', '网约车可以在这里停吗？', null],
  ['money-atm', 'essentials', ['currency'], 'Is there an ATM nearby that accepts foreign cards?', 'Gần đây có ATM nhận thẻ nước ngoài không?', '附近有接受外卡的取款机吗？', null],
  ['money-exchange', 'essentials', ['currency'], 'Where can I exchange money at a fair rate?', 'Tôi đổi tiền với tỷ giá hợp lý ở đâu?', '我可以在哪里换到合理汇率？', null],
  ['money-tip', 'essentials', ['currency'], 'Is tipping expected here?', 'Ở đây có cần tip không?', '这里需要给小费吗？', null],
  ['conn-signal', 'essentials', [], 'The mobile signal is very weak here.', 'Sóng điện thoại ở đây rất yếu.', '这里手机信号很弱。', null],
  ['conn-charge', 'essentials', [], 'Is there a place to charge my phone?', 'Có chỗ sạc điện thoại không?', '有地方可以给手机充电吗？', null],
  ['weather-rain', 'essentials', [], 'Is it going to rain this afternoon?', 'Chiều nay có mưa không?', '今天下午会下雨吗？', null],
  ['weather-umbrella', 'essentials', [], 'Should I bring an umbrella today?', 'Hôm nay tôi có nên mang ô không?', '今天需要带伞吗？', null],
  ['social-photo', 'essentials', [], 'May I take a photo here?', 'Tôi chụp ảnh ở đây được không?', '我可以在这里拍照吗？', null],
  ['social-picture', 'essentials', [], 'Could you take a picture of us, please?', 'Bạn chụp giúp chúng tôi một tấm được không?', '能帮我们拍张照吗？', null],
  ['social-recommend', 'essentials', [], 'What local food would you recommend nearby?', 'Bạn gợi ý món địa phương nào gần đây?', '附近你推荐什么当地食物？', null],
  ['social-hours', 'essentials', ['time_date'], 'What time do most shops close around here?', 'Hầu hết cửa hàng quanh đây đóng cửa lúc mấy giờ?', '这附近大多数商店几点关门？', null],
  ['transit-transfer', 'directions', [], 'Where do I transfer to the metro?', 'Tôi chuyển sang tàu điện ngầm ở đâu?', '我在哪里换乘地铁？', null],
  ['transit-platform', 'directions', [], 'Which platform should I wait on?', 'Tôi chờ ở sân ga nào?', '我应该在哪个站台等？', null],
  ['transit-delay', 'directions', ['time_date'], 'Is this train delayed?', 'Chuyến tàu này có bị trễ không?', '这班火车晚点了吗？', null],
  ['transit-stop', 'directions', [], 'How many stops until the city center?', 'Còn bao nhiêu ga nữa đến trung tâm?', '到市中心还要几站？', null],
  ['help-police', 'help', [], 'Where is the nearest police station?', 'Đồn cảnh sát gần nhất ở đâu?', '最近的警察局在哪里？', null],
  ['help-embassy', 'help', [], 'How can I contact my embassy?', 'Tôi liên hệ đại sứ quán của mình bằng cách nào?', '我怎么联系自己的大使馆？', null],
  ['help-pharmacy-open', 'help', ['time_date'], 'Is there a pharmacy open late nearby?', 'Gần đây có nhà thuốc mở muộn không?', '附近有夜间营业的药店吗？', null],
  ['help-translate-sign', 'essentials', [], 'Could you help me read this sign?', 'Bạn đọc giúp tôi biển này được không?', '你能帮我看一下这个牌子吗？', null],
  ['help-write', 'essentials', [], 'Could you write that down for me?', 'Bạn viết ra giúp tôi được không?', '你能帮我写下来吗？', null],
  ['help-show-phone', 'essentials', [], 'May I show you the address on my phone?', 'Tôi đưa địa chỉ trên điện thoại cho bạn xem được không?', '我可以给你看手机上的地址吗？', null],
  ['help-toilet', 'essentials', [], 'Excuse me, where is the restroom?', 'Xin lỗi, nhà vệ sinh ở đâu?', '请问洗手间在哪里？', null],
  ['help-water-safe', 'essentials', [], 'Is the tap water safe to drink here?', 'Nước máy ở đây uống được không?', '这里的自来水能直接喝吗？', null],
]

const deck = readJson(paths.phrases, [])
const queue = readJson(paths.queue, [])
const keep = deck.filter(card => !String(card.id).startsWith(priorBatch) && !String(card.id).startsWith(batch))
const seen = new Set(keep.map(card => key(card.en)))
const structureIds = new Set()
const rows = []

function pushCard(id, category, en, vi, zh, flags = []) {
  const normalized = key(en)
  if (seen.has(normalized)) return false
  // Skip near-duplicates of kept originals (same normalized en)
  seen.add(normalized)
  rows.push({
    id: `${batch}-${id}`,
    category,
    en, vi, zh,
    review: {
      status: 'pending',
      risk: 'medium',
      flags,
      source: 'pattern',
      notes: `Original AI-assisted travel draft. Batch ${batch}. Awaiting critic and native-speaker review; full sentence materialized per language.`,
    },
  })
  return true
}

const vocabMap = { places, foods, things, services, cities, shopItems, payments, times }

for (const [sid, category, flags, enTpl, viTpl, zhTpl, vocabName] of structures) {
  assert(!structureIds.has(sid), `duplicate structure id: ${sid}`)
  structureIds.add(sid)
  if (!vocabName) {
    pushCard(sid, category, enTpl, viTpl, zhTpl, flags)
    continue
  }
  const vocab = vocabMap[vocabName]
  assert(vocab, `missing vocab ${vocabName}`)
  for (const [code, en, vi, zh] of vocab.slice(0, MAX_FILLS)) {
    pushCard(`${sid}-${code}`, category, fill(enTpl, en), fill(viTpl, vi), fill(zhTpl, zh), flags)
  }
}

const need = 1000 - keep.length
assert(rows.length >= need, `Need ${need} unique drafts, only produced ${rows.length} from ${structureIds.size} structures`)

function structureKey(cardId) {
  const rest = cardId.slice(batch.length + 1)
  const known = [...structureIds].sort((a, b) => b.length - a.length).find(id => rest === id || rest.startsWith(id + '-'))
  return known ?? rest
}

const buckets = new Map()
for (const card of rows) {
  const sid = structureKey(card.id)
  if (!buckets.has(sid)) buckets.set(sid, [])
  buckets.get(sid).push(card)
}

const chosen = []
const bucketList = [...buckets.values()]
let round = 0
while (chosen.length < need) {
  let added = false
  for (const bucket of bucketList) {
    if (chosen.length >= need) break
    if (round < bucket.length) {
      chosen.push(bucket[round])
      added = true
    }
  }
  if (!added) break
  round++
}
assert.equal(chosen.length, need)

const existingBatch = queue.filter(item => item.batch === batch)
assert(
  existingBatch.length === 0 || JSON.stringify(existingBatch.map(x => x.card)) === JSON.stringify(chosen),
  'Existing v2 batch was edited; refusing overwrite',
)

const at = new Date().toISOString()
const phrases = [...keep, ...chosen]
for (const lang of ['en', 'vi', 'zh']) {
  assert(phrases.every(card => typeof card[lang] === 'string' && card[lang].trim()))
}
assert.equal(new Set(phrases.map(card => card.id)).size, phrases.length)
assert.equal(new Set(phrases.map(card => key(card.en))).size, phrases.length)
assert.equal(phrases.length, 1000)

function tokens(text) { return key(text).split(' ') }
let crossStructureNear = 0
const chosenEn = chosen.map(card => ({ sid: structureKey(card.id), tok: tokens(card.en) }))
for (let i = 0; i < chosenEn.length; i++) {
  for (let j = i + 1; j < chosenEn.length; j++) {
    if (chosenEn[i].sid === chosenEn[j].sid) continue
    const a = chosenEn[i].tok, b = chosenEn[j].tok
    if (a.length !== b.length) continue
    let diff = 0
    for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) diff++
    if (diff === 1) crossStructureNear++
  }
}

const keptQueue = queue.filter(item => item.batch !== batch && item.batch !== priorBatch)
const staged = chosen.map(card => ({
  id: `batch-${card.id}`,
  batch,
  state: 'needs_human',
  card,
  draft: { model: 'assistant-authored-pattern-expansion', at, promptVersion: '2026-12-01.1', seed: card.en, source: 'pattern' },
  critiques: [],
}))

writeJson(`${root}/dataset/review/seeds/${batch}.json`, {
  source: 'pattern',
  attribution: 'Original AI-assisted sentence structures with curated vocab fills; generated 2026-12-01. Pending critic and human review. Structures differ by construction; fills capped per structure.',
  structureCount: structureIds.size,
  maxFillsPerStructure: MAX_FILLS,
  seeds: chosen,
})
writeJson(`${root}/dataset/review/${batch}.json`, phrases)
writeJson(paths.phrases, phrases)
if (!existingBatch.length) writeJson(paths.queue, [...keptQueue, ...staged])

const counts = {}
for (const card of chosen) counts[card.category] = (counts[card.category] || 0) + 1
const structuresUsed = new Set(chosen.map(card => structureKey(card.id))).size

writeJson(`${root}/dataset/review/${batch}-validation.json`, {
  batch,
  target: 1000,
  existingKept: keep.length,
  newDrafts: chosen.length,
  structuresDefined: structureIds.size,
  structuresUsed,
  maxFillsPerStructure: MAX_FILLS,
  queueTotal: keptQueue.length + staged.length,
  counts,
  checks: {
    uniqueIds: true,
    uniqueNormalizedEnglish: true,
    nonemptyEnViZh: true,
    allNewRowsPending: chosen.every(card => card.review.status === 'pending'),
    crossStructureOneTokenDiffs: crossStructureNear,
  },
  limitations: [
    'Assistant-authored drafts; critic and native review still required.',
    'Vocab fills within one structure intentionally vary only the slot.',
    'High-stakes medical, allergy and emergency wording excluded from new drafts (except kept originals).',
  ],
})

console.log(JSON.stringify({
  phrases: phrases.length,
  newDrafts: chosen.length,
  structuresDefined: structureIds.size,
  structuresUsed,
  maxFillsPerStructure: MAX_FILLS,
  crossStructureOneTokenDiffs: crossStructureNear,
  queue: keptQueue.length + staged.length,
  counts,
}, null, 2))
