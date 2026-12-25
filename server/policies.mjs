// The terms, the privacy policy and the refund policy, in English and Chinese. articles.mjs lists them and
// draws them. They describe what the site does now: when a payment provider, an AI service or the data that
// is kept changes, change the text and its `updated` date there. The two languages say the same thing.
import { link, NAME } from "./shared.mjs";

export const TERMS = { en: "/terms", zh: "/zh/terms" };
export const PRIVACY = { en: "/privacy", zh: "/zh/privacy" };
export const REFUNDS = { en: "/refunds", zh: "/zh/refunds" };

// Shown on every policy. It has to be an address that receives mail
export const SUPPORT_EMAIL = "support@dictationstudio.com";
export const REFUND_DAYS = 7;

const SITE_NAME = "www.dictationstudio.com";
const mail = link(`mailto:${SUPPORT_EMAIL}`, SUPPORT_EMAIL);

export function termsEn() {
  return {
    title: "Terms of Service",
    description: `The terms for using ${NAME}: accounts, memberships and payment, AI features, YouTube videos, acceptable use and how to contact us.`,
    heading: "Terms of Service",
    html: `<h1>Terms of Service</h1>
<p>These terms apply when you use ${NAME} at ${SITE_NAME}. By creating an account or buying a membership, you agree to them. If you don’t agree, please don’t use the service.</p>

<h2>Who runs the service</h2>
<p>${NAME} is run by an individual developer in mainland China, called “we” here. You can reach us at ${mail}.</p>

<h2>What the service is</h2>
<p>${NAME} is a tool for practising listening in a foreign language. It offers dictation sentence by sentence, answer checking, shadowing, word review, progress records and AI feedback. ${link("/about", `About ${NAME}`)} describes the features, the free allowance and the current prices.</p>
<p><strong>A membership pays for the practice tools and the AI features.</strong> We don’t sell videos or subtitles, and a membership gives you no rights in them.</p>

<h2>Your account</h2>
<ul>
<li>Give an email address that is yours, and keep your password safe.</li>
<li>An account is for one person. Please don’t share or resell it.</li>
<li>If you are under 18, ask a parent or guardian to agree to these terms and to any purchase.</li>
</ul>

<h2>Memberships and payment</h2>
<ul>
<li>The price, what is included and how long it lasts are shown before you pay.</li>
<li>Memberships are paid once. They don’t renew by themselves, and we don’t charge you again.</li>
<li>A yearly membership lasts 365 days. A lifetime membership lasts for as long as we run ${NAME}, not for your own lifetime.</li>
<li>Some AI features have an allowance for every 30 days, also with a membership. The allowances are shown with the prices.</li>
<li>Prices can change. A change doesn’t affect a membership you have already paid for.</li>
<li>Refunds are covered by the ${link(REFUNDS.en, "Refund Policy")}.</li>
</ul>

<h2>YouTube videos and subtitles</h2>
<p>Videos play in YouTube’s own embedded player and belong to their creators. We don’t host them or offer them for download. Practice text is based on the videos’ subtitles, and may have been edited for dictation. We are not affiliated with YouTube or the creators.</p>
<p>Your use of the player is also covered by the <a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>. A creator or YouTube can remove a video at any time, so a particular video may stop being available.</p>
<p><strong>If you own the rights to something shown here</strong> and want it corrected or removed, write to ${mail} with a link to it and a note on your rights. We will look into it, and remove it where that is justified.</p>

<h2>AI features</h2>
<p>Summaries, explanations, scores and suggestions are made by AI, and can be wrong or incomplete. Use them as help with practising, not as an official assessment of your language level.</p>

<h2>What isn’t allowed</h2>
<ul>
<li>Copying or downloading the videos, subtitles or practice text in bulk, or republishing them.</li>
<li>Getting around the free allowance, the payment or the security of the service.</li>
<li>Overloading the service, or using it through automated tools.</li>
<li>Sending us content that is illegal or that you have no right to share.</li>
</ul>
<p>We may limit or close an account that does these things. Where we can, we will tell you why first.</p>

<h2>Your content</h2>
<p>Your answers, recordings and feedback stay yours. You let us process them so that the service can work, as the ${link(PRIVACY.en, "Privacy Policy")} explains.</p>

<h2>Changes and interruptions</h2>
<p>We may change, add or remove features, and the service may sometimes be down. If we decide to close ${NAME}, we will announce it on the site in advance.</p>

<h2>Our responsibility</h2>
<p>The service is provided as it is. As far as the law allows, we are not liable for indirect losses, and our total liability to you is limited to what you paid us in the 12 months before the claim. Nothing here limits rights or liability that the law doesn’t allow to be limited.</p>

<h2>Law</h2>
<p>These terms are governed by the laws of mainland China. If you are a consumer elsewhere, you also keep the protection that the law of your country gives you. Please write to us first, so that we can try to settle the matter.</p>

<h2>Changes to these terms</h2>
<p>We may update these terms, and will change the date below when we do. We will announce important changes on the site.</p>`,
  };
}

export function termsZh() {
  return {
    title: "服务条款",
    description: `使用 ${NAME} 的条款：账号、会员与付款、AI 功能、YouTube 视频、使用规范和联系方式。`,
    heading: "服务条款",
    html: `<h1>服务条款</h1>
<p>你使用 ${NAME}（${SITE_NAME}）时，适用本条款。注册账号或购买会员，即表示你同意本条款。如果不同意，请不要使用本服务。</p>

<h2>谁在运营</h2>
<p>${NAME} 由中国大陆的一名个人开发者运营，下文称“我们”。联系邮箱：${mail}。</p>

<h2>服务内容</h2>
<p>${NAME} 是练习外语听力的工具，提供逐句听写、答案批改、跟读、单词复习、进度记录和 AI 反馈。具体功能、免费额度和当前价格见${link("/zh/about", `关于 ${NAME}`)}。</p>
<p><strong>会员费用购买的是练习工具和 AI 功能。</strong>我们不出售视频或字幕，购买会员也不会让你获得它们的任何权利。</p>

<h2>你的账号</h2>
<ul>
<li>请使用你自己的邮箱，并保管好密码。</li>
<li>一个账号只供一人使用，请不要共用或转卖。</li>
<li>未满 18 岁的用户，请先让父母或监护人同意本条款和任何购买。</li>
</ul>

<h2>会员与付款</h2>
<ul>
<li>付款前会显示价格、包含的内容和有效期。</li>
<li>会员是一次性付款，不会自动续费，我们也不会再次扣款。</li>
<li>年度会员有效期为 365 天。永久会员在 ${NAME} 运营期间一直有效，不是指你的终身。</li>
<li>部分 AI 功能每 30 天有使用额度，会员也一样。额度和价格列在一起。</li>
<li>价格可能调整，但不影响你已经付款的会员。</li>
<li>退款按${link(REFUNDS.zh, "退款政策")}处理。</li>
</ul>

<h2>YouTube 视频和字幕</h2>
<p>视频通过 YouTube 官方的嵌入式播放器播放，版权属于各个创作者。我们不存储视频，也不提供下载。练习文本来自视频字幕，可能为听写做过编辑。我们与 YouTube 和各创作者没有隶属关系。</p>
<p>使用播放器时，也适用 <a href="https://www.youtube.com/t/terms">YouTube 服务条款</a>。创作者或 YouTube 可能随时下架视频，所以某个视频可能会无法继续使用。</p>
<p><strong>如果你是权利人</strong>，希望更正或移除这里的内容，请发邮件到 ${mail}，附上内容链接和权利说明。我们会核实，理由成立的会移除。</p>

<h2>AI 功能</h2>
<p>总结、解析、评分和建议由 AI 生成，可能有错误或遗漏。请把它们当作练习的辅助，不要当作正式的语言水平评定。</p>

<h2>不允许的行为</h2>
<ul>
<li>批量复制、下载或转载视频、字幕或练习文本。</li>
<li>绕过免费额度、付款或安全措施。</li>
<li>让服务超负荷，或用自动化工具使用服务。</li>
<li>向我们发送违法内容，或你无权分享的内容。</li>
</ul>
<p>有这些行为的账号，我们可能会限制或关闭。在可行的情况下，我们会先说明原因。</p>

<h2>你的内容</h2>
<p>你的答案、录音和反馈仍归你所有。为了提供服务，你允许我们处理这些内容，具体见${link(PRIVACY.zh, "隐私政策")}。</p>

<h2>变更与中断</h2>
<p>我们可能会修改、增加或移除功能，服务也可能偶尔中断。如果决定停止运营 ${NAME}，我们会提前在网站上公告。</p>

<h2>我们的责任</h2>
<p>服务按现状提供。在法律允许的范围内，我们不对间接损失负责，对你的赔偿总额以你在提出主张前 12 个月内支付给我们的金额为限。法律不允许限制的权利和责任，不受本条款影响。</p>

<h2>适用法律</h2>
<p>本条款适用中国大陆法律。如果你是其他国家或地区的消费者，仍享有当地法律给你的保护。有争议时，请先联系我们，我们会尽量协商解决。</p>

<h2>条款更新</h2>
<p>我们可能会更新本条款，并同时修改下方的日期。重要变更会在网站上公告。</p>`,
  };
}

export function privacyEn() {
  return {
    title: "Privacy Policy",
    description: `What data ${NAME} collects, why, which services receive it, how long it is kept, and how to get a copy or have it deleted.`,
    heading: "Privacy Policy",
    html: `<h1>Privacy Policy</h1>
<p>This policy explains what ${NAME} (${SITE_NAME}) does with your data. The service is run by an individual developer in mainland China, whom you can reach at ${mail}. We don’t sell your data, and there are no ads of our own on the site.</p>

<h2>What we collect</h2>
<ul>
<li><strong>Account:</strong> your email address, name and picture. If you sign in with Google, they come from your Google account. If you sign up by email, your password is handled by our sign-in provider, and we can’t read it.</li>
<li><strong>Practice:</strong> your answers, progress, practice time, missed and saved words, settings, and the reports made from them.</li>
<li><strong>Voice:</strong> when you use the microphone, your speech is sent to be turned into text. We don’t keep the recording. Text you submit as an answer is kept with your practice.</li>
<li><strong>Orders:</strong> what you bought, the amount, the time, the order number and its status, and any invite code used. We don’t receive your bank card number or your payment password.</li>
<li><strong>Messages:</strong> feedback, pictures, error reports and suggestions you send us.</li>
<li><strong>Technical data:</strong> like most websites, our servers may record your IP address, browser type and the pages requested, to keep the service running and secure.</li>
</ul>

<h2>What we use it for</h2>
<ul>
<li>To run your account, check your answers and save your progress.</li>
<li>To give AI feedback and personal reports.</li>
<li>To handle payments, refunds and invite rewards.</li>
<li>To answer you, fix problems, prevent abuse and meet legal duties.</li>
</ul>
<p>Where the law asks for a legal basis, it is providing the service you asked for, our legitimate interest in keeping it secure and improving it, your consent (for the microphone, for example), or a legal duty.</p>

<h2>Which services receive data</h2>
<ul>
<li><strong>Supabase:</strong> sign-in and account emails. Emails are sent through Resend.</li>
<li><strong>Google:</strong> if you choose to sign in with Google.</li>
<li><strong>YouTube:</strong> plays the videos. YouTube receives your IP address and may use cookies, under the <a href="https://policies.google.com/privacy">Google Privacy Policy</a>.</li>
<li><strong>DeepSeek:</strong> creates AI feedback from the practice text, your answers and your practice results. We don’t add your name or email address.</li>
<li><strong>Alibaba Cloud:</strong> turns your speech into text when you use the microphone.</li>
<li><strong>ZPAY, and Alipay or WeChat Pay:</strong> process your payment.</li>
</ul>
<p>We may also share data when the law requires it. These services work in different countries, including mainland China and the United States, so your data may be processed outside your own country.</p>

<h2>Storage in your browser</h2>
<p>We use your browser’s local storage to keep you signed in and to remember settings such as layout and microphone. We don’t use it for advertising. You can clear it in your browser, which signs you out.</p>

<h2>How long we keep it</h2>
<p>We keep account and practice data while you have an account. When you ask us to delete the account, we delete them or make them anonymous. Order records may be kept longer where that is needed for accounting, disputes or the law.</p>

<h2>Your choices</h2>
<p>You can ask for a copy of your data, a correction or deletion, object to a use, or withdraw consent. Write to ${mail} from the address of your account, so that we know it’s you. You can turn off the microphone in your browser at any time. You can also complain to the data protection authority where you live.</p>

<h2>Children</h2>
<p>${NAME} is not meant for children under 14. If you believe a child has given us data without a parent’s consent, please tell us and we will delete it.</p>

<h2>Security</h2>
<p>We take reasonable steps to protect your data, such as encrypted connections and limited access. No online service can promise complete security.</p>

<h2>Changes to this policy</h2>
<p>We will change the date below when we update this policy, and announce important changes on the site.</p>`,
  };
}

export function privacyZh() {
  return {
    title: "隐私政策",
    description: `${NAME} 收集哪些数据、用来做什么、哪些服务会收到、保存多久，以及怎么获取副本或要求删除。`,
    heading: "隐私政策",
    html: `<h1>隐私政策</h1>
<p>本政策说明 ${NAME}（${SITE_NAME}）如何处理你的数据。本服务由中国大陆的一名个人开发者运营，联系邮箱：${mail}。我们不出售你的数据，网站上也没有我们自己投放的广告。</p>

<h2>我们收集什么</h2>
<ul>
<li><strong>账号：</strong>邮箱、名字和头像。用 Google 登录时，这些来自你的 Google 账号。用邮箱注册时，密码由登录服务商处理，我们无法看到。</li>
<li><strong>练习：</strong>你的答案、进度、练习时长、漏听和收藏的单词、设置，以及据此生成的报告。</li>
<li><strong>语音：</strong>使用麦克风时，你的语音会被发送去转成文字。我们不保存录音。作为答案提交的文字会和练习记录一起保存。</li>
<li><strong>订单：</strong>购买的内容、金额、时间、订单号和状态，以及使用的邀请码。我们不会收到你的银行卡号或支付密码。</li>
<li><strong>消息：</strong>你发给我们的反馈、图片、错误报告和建议。</li>
<li><strong>技术数据：</strong>和大多数网站一样，服务器可能会记录 IP 地址、浏览器类型和请求的页面，用来保证服务运行和安全。</li>
</ul>

<h2>我们用来做什么</h2>
<ul>
<li>管理账号、批改答案、保存进度。</li>
<li>提供 AI 反馈和个人报告。</li>
<li>处理付款、退款和邀请奖励。</li>
<li>回复你、修复问题、防止滥用，以及履行法律义务。</li>
</ul>
<p>在法律要求说明处理依据的地区，依据是：提供你要求的服务、我们维护安全和改进服务的正当利益、你的同意（例如使用麦克风），或法律义务。</p>

<h2>哪些服务会收到数据</h2>
<ul>
<li><strong>Supabase：</strong>处理登录和账号邮件。邮件通过 Resend 发送。</li>
<li><strong>Google：</strong>在你选择用 Google 登录时。</li>
<li><strong>YouTube：</strong>播放视频。YouTube 会收到你的 IP 地址，并可能使用 Cookie，适用 <a href="https://policies.google.com/privacy">Google 隐私政策</a>。</li>
<li><strong>DeepSeek：</strong>根据练习文本、你的答案和练习结果生成 AI 反馈。我们不会附上你的名字或邮箱。</li>
<li><strong>阿里云：</strong>在你使用麦克风时，把语音转成文字。</li>
<li><strong>ZPAY，以及支付宝或微信支付：</strong>处理你的付款。</li>
</ul>
<p>法律要求时，我们也可能提供数据。这些服务位于不同国家和地区，包括中国大陆和美国，所以你的数据可能会在你所在的国家或地区以外处理。</p>

<h2>浏览器里的存储</h2>
<p>我们用浏览器的本地存储来保持登录，并记住布局、麦克风等设置，不用于广告。你可以在浏览器里清除，清除后会退出登录。</p>

<h2>保存多久</h2>
<p>在你保留账号期间，我们会保存账号和练习数据。你要求删除账号后，我们会删除这些数据或做匿名处理。因记账、争议处理或法律需要，订单记录可能会保存更久。</p>

<h2>你的选择</h2>
<p>你可以要求获取数据副本、更正或删除数据，反对某种用途，或撤回同意。请用账号邮箱发邮件到 ${mail}，方便我们确认是你本人。你随时可以在浏览器里关闭麦克风权限，也可以向当地的数据保护机构投诉。</p>

<h2>儿童</h2>
<p>${NAME} 不面向 14 岁以下的儿童。如果你发现有儿童未经父母同意向我们提供了数据，请告诉我们，我们会删除。</p>

<h2>安全</h2>
<p>我们会采取合理措施保护数据，例如加密连接和限制访问。但任何在线服务都无法保证绝对安全。</p>

<h2>政策更新</h2>
<p>更新本政策时，我们会修改下方的日期。重要变更会在网站上公告。</p>`,
  };
}

export function refundsEn() {
  return {
    title: "Refund Policy",
    description: `You can get a full refund for a ${NAME} purchase within ${REFUND_DAYS} days of paying. How to ask, what happens next, and what applies later.`,
    heading: "Refund Policy",
    html: `<h1>Refund Policy</h1>
<p><strong>You can get a full refund within ${REFUND_DAYS} days of paying</strong>, for any membership or AI pack you bought from us. You don’t have to give a reason.</p>

<h2>How to ask for a refund</h2>
<ol>
<li>Write to ${mail} from the email address of your ${NAME} account.</li>
<li>Give the date and amount of the payment, and the order number if you have it.</li>
<li>We check the order and reply by email.</li>
</ol>
<p>What counts is the day you write to us, not the day we answer.</p>

<h2>What happens next</h2>
<ul>
<li>The money goes back the way you paid. If that isn’t possible, we agree on another way with you.</li>
<li>How long it takes to arrive depends on the payment provider.</li>
<li>What you bought ends when the refund is made. Your account and practice records stay, with the free allowance.</li>
</ul>

<h2>After ${REFUND_DAYS} days</h2>
<p>Payments are normally not refunded after ${REFUND_DAYS} days, also when part of the membership is unused. We still refund you when:</p>
<ul>
<li>you were charged twice, or charged the wrong amount;</li>
<li>you paid but didn’t get what you bought, and we can’t fix it;</li>
<li>the law gives you a right to a refund.</li>
</ul>

<h2>Cancelling</h2>
<p>Memberships are paid once and don’t renew, so there is nothing to cancel. A yearly membership simply ends.</p>

<h2>Your legal rights</h2>
<p>This policy comes on top of the rights that consumer law gives you, and doesn’t limit them. See also the ${link(TERMS.en, "Terms of Service")}.</p>`,
  };
}

export function refundsZh() {
  return {
    title: "退款政策",
    description: `在 ${NAME} 购买后 ${REFUND_DAYS} 天内可以全额退款。这里说明怎么申请、之后怎么处理，以及超过期限的情况。`,
    heading: "退款政策",
    html: `<h1>退款政策</h1>
<p><strong>付款后 ${REFUND_DAYS} 天内可以全额退款</strong>，适用于你从我们这里购买的任何会员或 AI 包，不需要说明理由。</p>

<h2>怎么申请</h2>
<ol>
<li>用你的 ${NAME} 账号邮箱，发邮件到 ${mail}。</li>
<li>写明付款日期和金额，有订单号也请附上。</li>
<li>我们核对订单后，会用邮件回复你。</li>
</ol>
<p>是否在期限内，以你发邮件的日期为准，不以我们回复的日期为准。</p>

<h2>之后怎么处理</h2>
<ul>
<li>款项按原付款方式退回。如果无法原路退回，我们会和你商定其他方式。</li>
<li>到账时间取决于支付服务商。</li>
<li>退款后，所购内容随即失效。账号和练习记录会保留，并恢复为免费额度。</li>
</ul>

<h2>超过 ${REFUND_DAYS} 天</h2>
<p>超过 ${REFUND_DAYS} 天后，一般不再退款，会员还有剩余时间也一样。但以下情况我们仍会退款：</p>
<ul>
<li>重复扣款，或扣款金额有误；</li>
<li>付款后没有得到所购内容，而且我们无法解决；</li>
<li>法律规定你有权退款。</li>
</ul>

<h2>取消会员</h2>
<p>会员是一次性付款，不会自动续费，所以不需要取消。年度会员到期后会自动结束。</p>

<h2>你的法定权利</h2>
<p>本政策是在消费者保护法给你的权利之外提供的，不会限制这些权利。另见${link(TERMS.zh, "服务条款")}。</p>`,
  };
}
