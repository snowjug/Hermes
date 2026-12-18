"""The eight looks of the Cloud Lab Short: a neutral white-paper look (the form alone) and the seven lighting rigs of engine/library.mjs.
Bearing / elevation / halo are the rigs' own numbers; the colours are paper colours chosen against the project's own renders
(batch/cloudlab/assets/real/v_light_*_1280.png) and the rigs' zenith / horizon / direct colours. Plain data, shared with the plate through data/looks.json.
face = [base, k_toward_light, k_front_sheet, k_top]: how bright a sheet's face is (0 = shade colour, 1 = lit colour)."""

ORDER = ['neutral', 'alpine', 'silver', 'dawn', 'gold', 'ember', 'storm', 'moon']

LOOKS = {
    'neutral': dict(
        title='White paper', bearing=40, elev=30, halo=0.3,
        sky=['#0F1A33', '#1B2D5A', '#33508F'], below='#0D1630', horizon_y=0.47,
        lit='#FFFCF4', mid='#E9E6E0', shade='#B7C0D6', face=[0.30, 0.30, 0.38, 0.12], fibre=0.030, edge=0.55,
        rimc='#FFFFFF', rim=0.0, rimw=6, shadow='#070D22', shadowk=1.0,
        hills=['#172A57', '#0C1631'], sun='#FFF3D6', glow='#9DB4E0', accent='#FCA311'),
    'alpine': dict(
        title='High altitude', sun_xy=(850, 420), bearing=73, elev=38, halo=0.32,
        sky=['#1C3A6B', '#4C7DB0', '#A9CCE2'], below='#5D86AA', horizon_y=0.47,
        lit='#FFFFFF', mid='#DCE5F0', shade='#7F97BA', face=[0.28, 0.34, 0.34, 0.14], fibre=0.028, edge=0.55,
        rimc='#FFFFFF', rim=0.35, rimw=6, shadow='#142B52', shadowk=0.95,
        hills=['#6E94BC', '#2C4C78'], sun='#FFFBE8', glow='#FFFFFF', accent='#7BDFF2'),
    'silver': dict(
        title='Silver lining', sun_xy=(330, 490), bearing=-11, elev=12.4, halo=1.06,
        sky=['#252E3C', '#4A5666', '#8C99A8'], below='#3A4452', horizon_y=0.47,
        lit='#F2F5F9', mid='#8D9AAC', shade='#3A4455', face=[0.18, 0.30, 0.32, 0.14], fibre=0.030, edge=0.50,
        rimc='#F4F8FF', rim=0.95, rimw=11, shadow='#0A0F18', shadowk=0.65,
        hills=['#4D5A6B', '#222B38'], sun='#FFFFFF', glow='#E6EEF8', accent='#D9E3F0'),
    'dawn': dict(
        title='Pastel dawn', sun_xy=(110, 700), bearing=-54, elev=7, halo=0.67,
        sky=['#5A6EA6', '#B398B4', '#F6C5B8'], below='#B58EA2', horizon_y=0.47,
        lit='#FFEAE4', mid='#DDB9C6', shade='#8C7499', face=[0.26, 0.34, 0.34, 0.14], fibre=0.030, edge=0.55,
        rimc='#FFD2BC', rim=0.55, rimw=8, shadow='#3A2C5E', shadowk=0.95,
        hills=['#A98BA8', '#5C4C80'], sun='#FFE8D2', glow='#FFC9B0', accent='#E5446D'),
    'gold': dict(
        title='Golden hour', sun_xy=(820, 530), bearing=56, elev=13, halo=0.92,
        sky=['#394270', '#8C7089', '#F2C57C'], below='#B88E6E', horizon_y=0.47,
        lit='#FFF2D2', mid='#E6C8A2', shade='#8A7494', face=[0.24, 0.36, 0.34, 0.14], fibre=0.030, edge=0.55,
        rimc='#FFD58A', rim=0.75, rimw=8, shadow='#2C2048', shadowk=0.95,
        hills=['#A98770', '#4A3858'], sun='#FFE7A8', glow='#FFC25A', accent='#FCA311'),
    'ember': dict(
        title='Afterglow', sun_xy=(230, 860), bearing=-19, elev=2, halo=1.14,
        sky=['#3E1A2C', '#A93F2E', '#F58A3A'], below='#7A2C2C', horizon_y=0.47,
        lit='#FFB070', mid='#6A2E40', shade='#2E1530', face=[0.06, 0.28, 0.22, 0.10], fibre=0.030, edge=0.45,
        rimc='#FFA85A', rim=1.15, rimw=11, shadow='#1C0C1E', shadowk=0.7,
        hills=['#7A2C30', '#2C1424'], sun='#FFD08A', glow='#FF8A3A', accent='#FFD27A'),
    'storm': dict(
        title='Storm light', sun_xy=(730, 620), bearing=32, elev=9, halo=0.745,
        sky=['#273030', '#44504E', '#7E8C86'], below='#3C4846', horizon_y=0.47,
        lit='#E4E8DF', mid='#98A19C', shade='#46535A', face=[0.16, 0.30, 0.32, 0.12], fibre=0.032, edge=0.50,
        rimc='#E8F0E4', rim=0.45, rimw=7, shadow='#0F1618', shadowk=0.7,
        hills=['#475553', '#1F292B'], sun='#F2F4EA', glow='#C9D4CC', accent='#9DE8C4'),
    'moon': dict(
        title='Moonlight', sun_xy=(650, 480), bearing=21, elev=11.5, halo=0.52,
        sky=['#060D24', '#10234A', '#2A4A80'], below='#0C1A3A', horizon_y=0.47,
        lit='#E2EEFF', mid='#7C9BC8', shade='#2D4772', face=[0.14, 0.30, 0.30, 0.12], fibre=0.030, edge=0.50,
        rimc='#BCD6FF', rim=0.75, rimw=8, shadow='#040A1A', shadowk=0.75,
        hills=['#1A3060', '#0A1430'], sun='#FFF6D8', glow='#A9C6FF', accent='#BCD6FF'),
}
